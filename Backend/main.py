import base64
import hashlib
import hmac
import json
import logging
import os
import re
import secrets
import smtplib
import sqlite3
import ssl
import uuid
from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import quote, urlsplit
from urllib.request import Request, urlopen
from typing import Literal

from dotenv import load_dotenv
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException, Request as FastAPIRequest
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator, model_validator

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

# Ubicación del archivo SQLite que guarda los usuarios.
DATABASE = BASE_DIR / "database.sqlite3"
USE_LOCAL_SQLITE = os.getenv("USE_LOCAL_SQLITE", "").strip().lower() in {"1", "true", "yes"}
DATABASE_URL = "" if USE_LOCAL_SQLITE else os.getenv("DATABASE_URL", "").strip()
SERVICE_UPLOAD_DIR = BASE_DIR / "uploads" / "services"
SECRET = os.getenv("APP_SECRET", "cambia-esta-clave-en-produccion")
logger = logging.getLogger(__name__)

# Inicia FastAPI y permite consultas desde el Frontend de React.
app = FastAPI(title="Naturaleza Viva API")
app.mount(
    "/uploads/services",
    StaticFiles(directory=str(SERVICE_UPLOAD_DIR), check_dir=False),
    name="service-images",
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in (
            os.getenv(
                "FRONTEND_URL",
                "http://localhost:5173,http://127.0.0.1:5173,https://will-rooted-web.onrender.com",
            )
        ).split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ROLES = {
    "superadmin": {
        "label": "Superadministrador",
        "description": "Control completo de cuentas, roles y configuración.",
        "permissions": [
            "Consultar el resumen, las cuentas y los roles.",
            "Editar, activar, desactivar y eliminar cuentas.",
            "Asignar y administrar todos los roles.",
            "No puede desactivar o eliminar su propia cuenta ni dejar el sistema sin un administrador activo.",
        ],
    },
    "admin": {
        "label": "Administrador",
        "description": "Control completo de usuarios, estados y roles.",
        "permissions": [
            "Consultar el resumen, las cuentas y los roles.",
            "Editar y activar o desactivar cuentas, excepto las de superadministrador.",
            "Asignar roles de usuario, editor y administrador.",
            "Eliminar cuentas de usuario y editor; no puede eliminar administradores.",
        ],
    },
    "editor": {
        "label": "Editor",
        "description": "Puede administrar servicios según los permisos asignados.",
        "permissions": [
            "Iniciar sesión y navegar las páginas públicas.",
            "Administrar servicios según los permisos asignados por un administrador.",
            "Los permisos se configuran individualmente para cada empleado.",
        ],
    },
    "user": {
        "label": "Usuario",
        "description": "Acceso a las funciones de una cuenta estándar.",
        "permissions": [
            "Iniciar sesión y consultar su perfil.",
            "Navegar las páginas públicas.",
            "No tiene acceso al panel ni a las operaciones administrativas.",
        ],
    },
}
SERVICE_PERMISSIONS = ("view", "create", "edit", "delete")


class DatabaseConnection:
    # Mantiene las consultas iguales para SQLite y PostgreSQL.
    def __init__(self, connection, is_postgres=False):
        self.connection = connection
        self.is_postgres = is_postgres

    def execute(self, query, parameters=()):
        if self.is_postgres:
            query = query.replace("?", "%s")
        return self.connection.execute(query, parameters)

    def commit(self):
        self.connection.commit()

    def rollback(self):
        self.connection.rollback()

    def close(self):
        self.connection.close()


def get_database():
    # Usa Neon si hay URL; sin ella, conserva la base SQLite local.
    if DATABASE_URL:
        import psycopg
        from psycopg.rows import dict_row

        connection = psycopg.connect(
            DATABASE_URL,
            row_factory=dict_row,
            prepare_threshold=None,
        )
        return DatabaseConnection(connection, is_postgres=True)

    connection = sqlite3.connect(DATABASE)
    connection.row_factory = sqlite3.Row
    return DatabaseConnection(connection)


def hash_password(password):
    # Convierte la contraseña en un valor seguro que no se puede leer directamente.
    salt = os.urandom(16)
    result = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 100000)
    return f"{base64.b64encode(salt).decode()}${base64.b64encode(result).decode()}"


def verify_password(password, stored):
    # Comprueba una contraseña comparándola con el valor cifrado almacenado.
    salt_text, result_text = stored.split("$")
    salt = base64.b64decode(salt_text)
    expected = base64.b64decode(result_text)
    result = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 100000)
    return hmac.compare_digest(result, expected)


def validate_password_strength(value):
    requirements = (
        (r"[A-Z]", "una letra mayúscula"),
        (r"[a-z]", "una letra minúscula"),
        (r"\d", "un número"),
        (r"[^A-Za-z0-9]", "un carácter especial"),
    )
    for pattern, requirement in requirements:
        if not re.search(pattern, value):
            raise ValueError(f"La contraseña debe incluir {requirement}")
    return value


def get_smtp_settings():
    host = os.getenv("SMTP_HOST", "").strip()
    username = os.getenv("SMTP_USERNAME", "").strip()
    password = os.getenv("SMTP_PASSWORD", "")
    if host.lower() == "smtp.gmail.com":
        password = "".join(password.split())
    sender = os.getenv("SMTP_FROM_EMAIL", username).strip()
    security_mode = os.getenv("SMTP_SECURITY", "starttls").strip().lower()
    frontend_url = os.getenv("FRONTEND_URL", "http://127.0.0.1:5173").strip().rstrip("/")
    port_text = os.getenv("SMTP_PORT", "587").strip()

    if not all((host, sender, frontend_url)):
        return None
    if bool(username) != bool(password):
        raise ValueError("SMTP_USERNAME y SMTP_PASSWORD deben configurarse juntos")
    if host.lower() == "smtp.gmail.com" and len(password) != 16:
        raise ValueError("Gmail requiere una contraseña de aplicación de 16 caracteres")
    if security_mode not in ("starttls", "ssl"):
        raise ValueError("SMTP_SECURITY debe ser starttls o ssl")
    try:
        port = int(port_text)
    except ValueError as error:
        raise ValueError("SMTP_PORT debe ser un puerto numérico válido") from error
    if not 1 <= port <= 65535:
        raise ValueError("SMTP_PORT debe estar entre 1 y 65535")

    return {
        "host": host,
        "port": port,
        "username": username,
        "password": password,
        "sender": sender,
        "security_mode": security_mode,
        "frontend_url": frontend_url,
    }


def get_password_reset_delivery():
    delivery_mode = os.getenv("PASSWORD_RESET_DELIVERY", "resend").strip().lower()
    if delivery_mode == "console":
        if os.getenv("APP_ENV", "").strip().lower() != "development":
            raise ValueError("La entrega por consola solo está permitida en desarrollo")
        frontend_url = os.getenv(
            "FRONTEND_URL",
            "http://127.0.0.1:5173",
        ).strip().rstrip("/")
        frontend = urlsplit(frontend_url)
        if (
            frontend.scheme != "http"
            or frontend.hostname not in {"localhost", "127.0.0.1"}
            or frontend.username
            or frontend.password
            or frontend.query
            or frontend.fragment
        ):
            raise ValueError("La entrega por consola requiere una URL frontend de localhost")
        return {"mode": "console", "frontend_url": frontend_url}
    if delivery_mode != "resend":
        raise ValueError("PASSWORD_RESET_DELIVERY debe ser resend o console")

    resend_settings = get_resend_settings()
    if not resend_settings:
        raise ValueError("El servicio Resend de recuperación no está configurado")
    return {"mode": "resend", "resend_settings": resend_settings}


def get_resend_settings():
    api_key = os.getenv("RESEND_API_KEY", "").strip()
    sender = os.getenv("RESEND_FROM_EMAIL", "").strip()
    frontend_url = os.getenv("FRONTEND_URL", "http://127.0.0.1:5173").strip().rstrip("/")
    if not all((api_key, sender, frontend_url)):
        return None
    return {
        "api_key": api_key,
        "sender": sender,
        "frontend_url": frontend_url,
    }


def deliver_smtp_message(message, settings):
    context = ssl.create_default_context()
    connection_class = (
        smtplib.SMTP_SSL
        if settings["security_mode"] == "ssl"
        else smtplib.SMTP
    )
    with connection_class(
        settings["host"],
        settings["port"],
        timeout=10,
        **({"context": context} if settings["security_mode"] == "ssl" else {}),
    ) as server:
        if settings["security_mode"] == "starttls":
            server.starttls(context=context)
        if settings["username"]:
            server.login(settings["username"], settings["password"])
        server.send_message(message)


def send_password_reset_email(recipient, token, token_hash, user_id, settings):
    reset_url = f"{settings['frontend_url']}/restablecer?token={quote(token)}"
    payload = {
        "from": settings["sender"],
        "to": [recipient],
        "subject": "Restablece tu contraseña de Wild & Rooted",
        "text": (
            "Recibimos una solicitud para restablecer la contraseña de tu cuenta.\n\n"
            f"Abre este enlace para crear una nueva contraseña (válido por 30 minutos):\n{reset_url}\n\n"
            "Si no solicitaste este cambio, puedes ignorar este mensaje."
        ),
    }
    request = Request(
        "https://api.resend.com/emails",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {settings['api_key']}",
            "Content-Type": "application/json",
            "User-Agent": "WildRooted-Backend/1.0",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=10) as response:
            response.read()
    except HTTPError as error:
        try:
            response_data = json.loads(error.read().decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            response_data = {}
        detail = response_data.get("message", "Respuesta de error sin detalle")
        if not isinstance(detail, str):
            detail = "Respuesta de error sin detalle"
        detail = re.sub(
            r"\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b",
            "[correo oculto]",
            detail,
            flags=re.IGNORECASE,
        ).replace(settings["api_key"], "[clave oculta]")
        logger.error(
            "Resend rechazó el restablecimiento para user_id=%s (HTTP %s): %s",
            user_id,
            error.code,
            detail,
        )
    except (OSError, URLError):
        logger.exception("No se pudo enviar un correo de restablecimiento para el usuario %s", user_id)


def log_password_reset_link(user_id, token, frontend_url):
    reset_url = f"{frontend_url}/restablecer?token={quote(token)}"
    logger.warning("LOCAL DEVELOPMENT PASSWORD RESET LINK for user_id=%s: %s", user_id, reset_url)


def create_token(user_id, password_hash, remember=False):
    lifetime = timedelta(hours=24) if remember else timedelta(minutes=30)
    payload_data = {
        "id": user_id,
        "exp": int((datetime.now(timezone.utc) + lifetime).timestamp()),
        "pwd": hashlib.sha256(password_hash.encode()).hexdigest(),
    }
    payload = base64.urlsafe_b64encode(json.dumps(payload_data).encode()).decode()
    signature = hmac.new(SECRET.encode(), payload.encode(), hashlib.sha256).digest()
    return f"{payload}.{base64.urlsafe_b64encode(signature).decode()}"


security = HTTPBearer()
optional_security = HTTPBearer(auto_error=False)


def current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    # Verifica que el usuario haya iniciado sesión.
    try:
        payload_text, signature_text = credentials.credentials.split(".")
        signature = base64.urlsafe_b64decode(signature_text)
        expected = hmac.new(SECRET.encode(), payload_text.encode(), hashlib.sha256).digest()
        if not hmac.compare_digest(signature, expected):
            raise ValueError
        payload = json.loads(base64.urlsafe_b64decode(payload_text))
        if (
            not isinstance(payload, dict)
            or type(payload.get("exp")) is not int
            or payload["exp"] <= int(datetime.now(timezone.utc).timestamp())
            or not isinstance(payload.get("pwd"), str)
        ):
            raise ValueError
        connection = get_database()
        user = connection.execute("SELECT * FROM users WHERE id = ?", (payload["id"],)).fetchone()
        connection.close()
        if not user or not user["active"]:
            raise ValueError
        password_fingerprint = hashlib.sha256(user["password_hash"].encode()).hexdigest()
        if not hmac.compare_digest(payload["pwd"], password_fingerprint):
            raise ValueError
        return user
    except Exception:
        raise HTTPException(status_code=401, detail="Credenciales inválidas")


def require_admin(user=Depends(current_user)):
    # Admin y Superadmin conservan acceso total a las funciones administrativas.
    if user["role"] not in ("admin", "superadmin"):
        raise HTTPException(status_code=403, detail="No tienes autorización")
    return user


def require_service_permission(user, permission):
    if user["role"] in ("admin", "superadmin"):
        return
    if user["role"] != "editor" or permission not in SERVICE_PERMISSIONS:
        raise HTTPException(status_code=403, detail="No tienes autorización")
    connection = get_database()
    row = connection.execute(
        "SELECT allowed FROM user_service_permissions WHERE user_id = ? AND permission = ?",
        (user["id"], permission),
    ).fetchone()
    connection.close()
    if not row or not row["allowed"]:
        raise HTTPException(status_code=403, detail="No tienes permiso para esta acción")


def get_user_service_permissions(connection, user_id):
    rows = connection.execute(
        "SELECT permission FROM user_service_permissions WHERE user_id = ? AND allowed = TRUE",
        (user_id,),
    ).fetchall()
    return [row["permission"] for row in rows]


def save_user_service_permissions(connection, user_id, permissions):
    connection.execute(
        "DELETE FROM user_service_permissions WHERE user_id = ?",
        (user_id,),
    )
    for permission in SERVICE_PERMISSIONS:
        connection.execute(
            """
            INSERT INTO user_service_permissions (user_id, permission, allowed)
            VALUES (?, ?, ?)
            """,
            (user_id, permission, permission in permissions),
        )


class RegisterRequest(BaseModel):
    # Datos que el Frontend envía al registrar un usuario.
    firstName: str = Field(min_length=2, max_length=60)
    lastName: str = Field(min_length=2, max_length=60)
    documentType: str = Field(min_length=2, max_length=5)
    documentNumber: str = Field(min_length=5, max_length=20)
    address: str = Field(min_length=5, max_length=160)
    phone: str = Field(min_length=7, max_length=22)
    email: str = Field(min_length=6, max_length=254)
    password: str = Field(min_length=12, max_length=128)
    dataConsent: bool

    @field_validator("firstName", "lastName")
    @classmethod
    def validate_name(cls, value):
        value = " ".join(value.split())
        if not re.fullmatch(r"[^\W\d_][\w .'-]*", value, flags=re.UNICODE):
            raise ValueError("Usa letras, espacios, apóstrofos o guiones")
        return value

    @field_validator("documentType")
    @classmethod
    def validate_document_type(cls, value):
        if value not in ("CC", "CE", "TI", "PAS"):
            raise ValueError("Selecciona un tipo de documento válido")
        return value

    @field_validator("documentNumber")
    @classmethod
    def validate_document_number(cls, value):
        if not re.fullmatch(r"[A-Za-z0-9.-]{5,20}", value):
            raise ValueError("El documento debe tener entre 5 y 20 caracteres válidos")
        return value

    @field_validator("address")
    @classmethod
    def validate_address(cls, value):
        value = " ".join(value.split())
        if len(value) < 5:
            raise ValueError("La dirección debe tener al menos 5 caracteres")
        return value

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value):
        value = value.strip()
        digits = re.sub(r"\D", "", value)
        if not re.fullmatch(r"\+?[\d\s().-]+", value) or not 7 <= len(digits) <= 15:
            raise ValueError("Ingresa un teléfono válido con 7 a 15 dígitos")
        return value

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        value = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Ingresa un correo electrónico válido")
        return value

    @field_validator("password")
    @classmethod
    def validate_password(cls, value):
        return validate_password_strength(value)

    @model_validator(mode="after")
    def validate_consent(self):
        if not self.dataConsent:
            raise ValueError("Debes aceptar el tratamiento de datos")
        return self


class LoginRequest(BaseModel):
    email: str = Field(min_length=6, max_length=254)
    password: str = Field(min_length=1, max_length=128)
    remember: bool = False

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        value = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Ingresa un correo electrónico válido")
        return value


class RecoverRequest(BaseModel):
    email: str = Field(min_length=6, max_length=254)

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        value = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Ingresa un correo electrónico válido")
        return value


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=32, max_length=128)
    password: str = Field(min_length=12, max_length=128)

    @field_validator("token")
    @classmethod
    def validate_token(cls, value):
        if not re.fullmatch(r"[A-Za-z0-9_-]{32,128}", value):
            raise ValueError("El enlace de recuperación no es válido")
        return value

    @field_validator("password")
    @classmethod
    def validate_password(cls, value):
        return validate_password_strength(value)


class ContactRequest(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    email: str = Field(min_length=6, max_length=254)
    subject: str = Field(min_length=3, max_length=120)
    message: str = Field(min_length=10, max_length=2000)

    @field_validator("name")
    @classmethod
    def validate_name(cls, value):
        value = " ".join(value.split())
        if not re.fullmatch(r"[^\W\d_][\w .'-]*", value, flags=re.UNICODE):
            raise ValueError("Ingresa un nombre válido")
        return value

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        value = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Ingresa un correo electrónico válido")
        return value

    @field_validator("subject")
    @classmethod
    def validate_subject(cls, value):
        value = " ".join(value.split())
        if not 3 <= len(value) <= 120:
            raise ValueError("El asunto debe tener entre 3 y 120 caracteres")
        return value

    @field_validator("message")
    @classmethod
    def validate_message(cls, value):
        value = value.strip()
        if not 10 <= len(value) <= 2000:
            raise ValueError("El mensaje debe tener entre 10 y 2000 caracteres")
        return value


class UserUpdate(BaseModel):
    active: bool | None = None
    role: str | None = None
    firstName: str | None = Field(default=None, min_length=2, max_length=60)
    lastName: str | None = Field(default=None, min_length=2, max_length=60)
    phone: str | None = Field(default=None, min_length=7, max_length=22)
    email: str | None = Field(default=None, min_length=6, max_length=254)
    servicePermissions: list[str] | None = Field(default=None, max_length=4)

    @field_validator("firstName", "lastName")
    @classmethod
    def validate_name(cls, value):
        if value is None:
            return value
        value = " ".join(value.split())
        if len(value) < 2 or not re.fullmatch(r"[^\W\d_][\w .'-]*", value, flags=re.UNICODE):
            raise ValueError("Usa letras, espacios, apóstrofos o guiones")
        return value

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value):
        if value is None:
            return value
        value = value.strip()
        digits = re.sub(r"\D", "", value)
        if not re.fullmatch(r"\+?[\d\s().-]+", value) or not 7 <= len(digits) <= 15:
            raise ValueError("Ingresa un teléfono válido con 7 a 15 dígitos")
        return value

    @field_validator("email")
    @classmethod
    def validate_email(cls, value):
        if value is None:
            return value
        value = value.strip().lower()
        if not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", value):
            raise ValueError("Ingresa un correo electrónico válido")
        return value

    @field_validator("role")
    @classmethod
    def validate_role(cls, value):
        if value is not None and not re.fullmatch(r"[a-z][a-z0-9_-]{1,39}", value):
            raise ValueError("El identificador del rol no es válido")
        return value

    @field_validator("servicePermissions")
    @classmethod
    def validate_service_permissions(cls, values):
        if values is None:
            return values
        if len(set(values)) != len(values) or any(
            permission not in SERVICE_PERMISSIONS for permission in values
        ):
            raise ValueError("La lista de permisos de servicios no es válida")
        return values

    @model_validator(mode="after")
    def require_update(self):
        if all(
            value is None
            for value in (
                self.active,
                self.role,
                self.firstName,
                self.lastName,
                self.phone,
                self.email,
                self.servicePermissions,
            )
        ):
            raise ValueError("Debes indicar un cambio para el usuario")
        return self


class RoleRequest(BaseModel):
    id: str = Field(min_length=2, max_length=40)
    label: str = Field(min_length=2, max_length=80)
    description: str = Field(min_length=5, max_length=300)
    permissions: list[str] = Field(default_factory=list, max_length=100)

    @field_validator("id")
    @classmethod
    def validate_role_id(cls, value):
        value = value.strip().lower()
        if not re.fullmatch(r"[a-z][a-z0-9_-]{1,39}", value):
            raise ValueError("El identificador debe usar letras minúsculas, números, guiones o guiones bajos")
        return value

    @field_validator("label", "description")
    @classmethod
    def normalize_text(cls, value):
        value = " ".join(value.split())
        if not value:
            raise ValueError("El campo no puede estar vacío")
        return value

    @field_validator("permissions")
    @classmethod
    def normalize_permissions(cls, values):
        normalized = []
        for value in values:
            text = " ".join(str(value).split())
            if text and text not in normalized:
                normalized.append(text)
        return normalized[:100]


class RoleUpdate(BaseModel):
    label: str | None = Field(default=None, min_length=2, max_length=80)
    description: str | None = Field(default=None, min_length=5, max_length=300)
    permissions: list[str] | None = Field(default=None, max_length=100)

    @model_validator(mode="after")
    def require_update(self):
        if self.label is None and self.description is None and self.permissions is None:
            raise ValueError("Debes indicar al menos un cambio")
        return self


class AdminPasswordResetRequest(BaseModel):
    password: str = Field(min_length=12, max_length=128)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value):
        return validate_password_strength(value)


class ServiceRequest(BaseModel):
    destination: str = Field(min_length=2, max_length=120)
    category: str = Field(min_length=2, max_length=60)
    title: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=10, max_length=1000)
    duration: str = Field(min_length=2, max_length=40)
    price: str = Field(min_length=1, max_length=30)
    imageIndex: int = Field(ge=0, le=5)
    imageUrl: str | None = Field(default=None, max_length=80)

    @field_validator("destination", "title", "description", "duration", "price")
    @classmethod
    def normalize_service_text(cls, value):
        value = " ".join(value.split())
        if not value:
            raise ValueError("El campo no puede estar vacío")
        return value

    @field_validator("category")
    @classmethod
    def normalize_service_category(cls, value):
        value = " ".join(value.split())
        if not value:
            raise ValueError("El campo no puede estar vacío")
        return "Río" if value.casefold() in {"rios", "ríos", "rio", "río"} else value

    @model_validator(mode="after")
    def normalize_cancun_category(self):
        destination = self.destination.casefold().replace("ú", "u")
        if self.category.casefold() == "na" and "cancun" in destination:
            self.category = "Costa"
        return self

    @field_validator("imageUrl")
    @classmethod
    def validate_image_url(cls, value):
        if value is not None and not re.fullmatch(
            r"/uploads/services/[a-f0-9]{32}\.(?:jpg|png|webp)",
            value,
        ):
            raise ValueError("La imagen seleccionada no es válida")
        return value


class ProductRequest(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    category: str = Field(min_length=2, max_length=60)
    description: str = Field(min_length=10, max_length=1500)
    priceCop: int = Field(gt=0, le=1_000_000_000)
    stock: int = Field(ge=0, le=1_000_000)
    imageIndex: int = Field(ge=0, le=9)
    active: bool = True

    @field_validator("name", "category", "description")
    @classmethod
    def normalize_product_text(cls, value):
        value = " ".join(value.split())
        if not value:
            raise ValueError("El campo no puede estar vacío")
        return value


class OrderItemRequest(BaseModel):
    itemType: Literal["service"]
    itemId: int = Field(gt=0)
    quantity: int = Field(ge=1, le=100)
    planType: Literal["individual", "couple", "home"] | None = None

    @model_validator(mode="after")
    def validate_service_plan(self):
        if self.itemType == "service":
            if self.planType == "individual" and self.quantity != 1:
                raise ValueError("El plan individual debe incluir exactamente 1 boleto")
            if self.planType == "couple" and self.quantity != 2:
                raise ValueError("El plan pareja debe incluir exactamente 2 boletos")
            if self.planType == "home" and not 3 <= self.quantity <= 6:
                raise ValueError("El plan hogar debe incluir entre 3 y 6 boletos")
            if self.planType is None:
                raise ValueError("Selecciona un plan para el servicio")
        return self


class OrderCreateRequest(BaseModel):
    customerName: str = Field(min_length=2, max_length=120)
    customerEmail: str = Field(min_length=6, max_length=254)
    customerPhone: str = Field(min_length=7, max_length=30)
    deliveryAddress: str | None = Field(default=None, max_length=240)
    city: str | None = Field(default=None, max_length=100)
    department: str | None = Field(default=None, max_length=100)
    items: list[OrderItemRequest] = Field(min_length=1, max_length=50)

    @field_validator("customerName", "customerPhone")
    @classmethod
    def normalize_order_text(cls, value):
        value = " ".join(value.split())
        if not value:
            raise ValueError("El campo no puede estar vacío")
        return value

    @field_validator("customerPhone")
    @classmethod
    def validate_order_phone(cls, value):
        digits = re.sub(r"\D", "", value)
        if not 7 <= len(digits) <= 15:
            raise ValueError("El teléfono debe contener entre 7 y 15 dígitos")
        return value

    @field_validator("customerEmail")
    @classmethod
    def validate_order_email(cls, value):
        value = value.strip().lower()
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", value):
            raise ValueError("Ingresa un correo electrónico válido")
        return value


class PaymentRequest(BaseModel):
    orderId: int = Field(gt=0)


class OrderStatusRequest(BaseModel):
    status: Literal["confirmed", "in_progress", "shipped", "completed", "cancelled"]


class ServiceImageUploadRequest(BaseModel):
    imageData: str = Field(min_length=30, max_length=7_000_100)


@app.on_event("startup")
def startup():
    # Crea la tabla y el administrador al iniciar el Backend.
    connection = get_database()
    id_column = (
        "BIGINT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY"
        if DATABASE_URL
        else "INTEGER PRIMARY KEY AUTOINCREMENT"
    )
    active_column = (
        "BOOLEAN NOT NULL DEFAULT TRUE"
        if DATABASE_URL
        else "INTEGER NOT NULL DEFAULT 1"
    )
    connection.execute(
        f"""
        CREATE TABLE IF NOT EXISTS users (
            id {id_column},
            first_name TEXT NOT NULL,
            last_name TEXT NOT NULL,
            document_type TEXT NOT NULL,
            document_number TEXT NOT NULL UNIQUE,
            address TEXT NOT NULL,
            phone TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'client',
            active {active_column},
            created_at TEXT NOT NULL
        )
        """
    )
    connection.execute(
        f"""
        CREATE TABLE IF NOT EXISTS password_reset_tokens (
            id {id_column},
            user_id BIGINT NOT NULL,
            token_hash TEXT NOT NULL UNIQUE,
            created_at TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            used_at TEXT
        )
        """
    )
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS roles (
            id TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            description TEXT NOT NULL,
            active INTEGER NOT NULL DEFAULT 1
        )
        """
    )
    connection.execute(
        f"""
        CREATE TABLE IF NOT EXISTS permissions (
            id {id_column},
            name TEXT NOT NULL UNIQUE
        )
        """
    )
    connection.execute(
        """
        CREATE TABLE IF NOT EXISTS role_permissions (
            role_id TEXT NOT NULL,
            permission_id INTEGER NOT NULL,
            PRIMARY KEY (role_id, permission_id)
        )
        """
    )
    connection.execute(
        f"""
        CREATE TABLE IF NOT EXISTS services (
            id {id_column},
            destination TEXT NOT NULL,
            category TEXT NOT NULL,
            title TEXT NOT NULL,
            description TEXT NOT NULL,
            duration TEXT NOT NULL,
            price TEXT NOT NULL,
            image_index INTEGER NOT NULL DEFAULT 0,
            image_url TEXT
        )
        """
    )
    connection.execute(
        f"""
        CREATE TABLE IF NOT EXISTS products (
            id {id_column},
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            description TEXT NOT NULL,
            price_cop BIGINT NOT NULL,
            stock INTEGER NOT NULL DEFAULT 0,
            image_index INTEGER NOT NULL DEFAULT 0,
            active {active_column},
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    connection.execute(
        f"""
        CREATE TABLE IF NOT EXISTS orders (
            id {id_column},
            reference TEXT NOT NULL UNIQUE,
            user_id BIGINT NOT NULL,
            customer_name TEXT NOT NULL,
            customer_email TEXT NOT NULL,
            customer_phone TEXT NOT NULL,
            delivery_address TEXT,
            city TEXT,
            department TEXT,
            subtotal_cop BIGINT NOT NULL,
            shipping_cop BIGINT NOT NULL DEFAULT 0,
            total_cop BIGINT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending',
            payment_status TEXT NOT NULL DEFAULT 'PENDING',
            payment_provider TEXT,
            payment_link_id TEXT UNIQUE,
            payment_url TEXT,
            inventory_reserved {"BOOLEAN" if DATABASE_URL else "INTEGER"} NOT NULL DEFAULT FALSE,
            reservation_expires_at TEXT,
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    connection.execute(
        f"""
        CREATE TABLE IF NOT EXISTS order_items (
            id {id_column},
            order_id BIGINT NOT NULL,
            item_type TEXT NOT NULL,
            item_id BIGINT NOT NULL,
            item_name TEXT NOT NULL,
            unit_price_cop BIGINT NOT NULL,
            quantity INTEGER NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    connection.execute(
        f"""
        CREATE TABLE IF NOT EXISTS payments (
            id {id_column},
            order_id BIGINT NOT NULL,
            provider TEXT NOT NULL,
            provider_link_id TEXT,
            provider_transaction_id TEXT UNIQUE,
            status TEXT NOT NULL,
            amount_in_cents BIGINT NOT NULL,
            currency TEXT NOT NULL DEFAULT 'COP',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL
        )
        """
    )
    if DATABASE_URL:
        image_column = connection.execute(
            """
            SELECT column_name FROM information_schema.columns
            WHERE table_schema = current_schema() AND table_name = 'services'
            AND column_name = 'image_url'
            """
        ).fetchone()
    else:
        image_column = next(
            (
                column
                for column in connection.execute("PRAGMA table_info(services)").fetchall()
                if column["name"] == "image_url"
            ),
            None,
        )
    if not image_column:
        connection.execute("ALTER TABLE services ADD COLUMN image_url TEXT")
    connection.execute(
        """
        UPDATE services SET category = 'Río'
        WHERE lower(trim(category)) IN ('rios', 'ríos', 'rio', 'río')
        """
    )
    connection.execute(
        """
        UPDATE services SET category = 'Costa'
        WHERE lower(trim(category)) = 'na'
          AND (lower(destination) LIKE ? OR lower(destination) LIKE ?)
        """,
        ("%cancun%", "%cancún%"),
    )
    connection.execute(
        f"""
        CREATE TABLE IF NOT EXISTS user_service_permissions (
            user_id BIGINT NOT NULL,
            permission TEXT NOT NULL,
            allowed {"BOOLEAN" if DATABASE_URL else "INTEGER"} NOT NULL,
            PRIMARY KEY (user_id, permission)
        )
        """
    )
    connection.execute(
        "CREATE INDEX IF NOT EXISTS idx_password_reset_user_created "
        "ON password_reset_tokens (user_id, created_at)"
    )
    connection.execute("CREATE INDEX IF NOT EXISTS idx_products_active_category ON products (active, category)")
    connection.execute("CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders (user_id, created_at)")
    connection.execute("CREATE INDEX IF NOT EXISTS idx_orders_status_payment ON orders (status, payment_status)")
    connection.execute("CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id)")

    # Seeds roles and permissions while preserving later customizations.
    for role_id, role in ROLES.items():
        connection.execute(
            """
            INSERT INTO roles (id, label, description, active) VALUES (?, ?, ?, 1)
            ON CONFLICT(id) DO NOTHING
            """,
            (role_id, role["label"], role["description"]),
        )
        for permission in role["permissions"]:
            connection.execute(
                """
                INSERT INTO permissions (name) VALUES (?)
                ON CONFLICT(name) DO NOTHING
                """,
                (permission,),
            )
            permission_row = connection.execute(
                "SELECT id FROM permissions WHERE name = ?",
                (permission,),
            ).fetchone()
            connection.execute(
                """
                INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?)
                ON CONFLICT(role_id, permission_id) DO NOTHING
                """,
                (role_id, permission_row["id"]),
            )
    connection.commit()

    # Migra los roles anteriores sin modificar las cuentas existentes.
    connection.execute("UPDATE users SET role = 'user' WHERE role = 'client'")
    for editor in connection.execute(
        "SELECT id FROM users WHERE role = 'editor'"
    ).fetchall():
        for permission in SERVICE_PERMISSIONS:
            connection.execute(
                """
                INSERT INTO user_service_permissions (user_id, permission, allowed)
                VALUES (?, ?, TRUE)
                ON CONFLICT(user_id, permission) DO NOTHING
                """,
                (editor["id"], permission),
            )

    if connection.execute("SELECT id FROM services LIMIT 1").fetchone() is None:
        default_services = (
            ("Amazonas, Colombia", "Selva", "Aventura entre bosques", "Recorre senderos verdes y conoce la riqueza de la selva.", "3 días", "$890.000 COP", 0),
            ("Valle de Cocora, Quindío", "Montaña", "Montañas y palmas", "Explora paisajes de montaña y camina entre palmas de cera.", "2 días", "$420.000 COP", 1),
            ("Parque Tayrona, Magdalena", "Costa", "Naturaleza junto al mar", "Disfruta de senderos, playas y vistas del Caribe colombiano.", "3 días", "$650.000 COP", 2),
            ("Llanos Orientales", "Fauna", "Encuentro con la fauna", "Observa la vida silvestre en sus paisajes naturales.", "3 días", "$720.000 COP", 3),
            ("Jardín, Antioquia", "Montaña", "Flores y caminos verdes", "Descubre jardines, montañas y senderos rurales.", "2 días", "$350.000 COP", 4),
            ("Caño Cristales, Meta", "Río", "Ríos de colores", "Conoce ríos y paisajes únicos en una aventura guiada.", "4 días", "$1.200.000 COP", 5),
        )
        for service in default_services:
            connection.execute(
                """
                INSERT INTO services
                (destination, category, title, description, duration, price, image_index)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                service,
            )

    # Crea o actualiza el administrador inicial si se configuraron sus datos.
    admin_email = os.getenv("ADMIN_EMAIL", "").strip().lower()
    admin_password = os.getenv("ADMIN_PASSWORD", "")
    if bool(admin_email) != bool(admin_password):
        connection.close()
        raise RuntimeError("Configura ADMIN_EMAIL y ADMIN_PASSWORD juntos en Backend/.env")
    if admin_email:
        if len(admin_password) < 10:
            connection.close()
            raise RuntimeError("ADMIN_PASSWORD debe tener al menos 10 caracteres")
        document_number = "ADMIN-" + hashlib.sha256(admin_email.encode()).hexdigest()[:20]
        existing_admin = connection.execute(
            "SELECT id FROM users WHERE email = ?",
            (admin_email,),
        ).fetchone()
        if existing_admin:
            connection.execute(
                "UPDATE users SET password_hash = ?, role = 'superadmin', active = TRUE WHERE id = ?",
                (hash_password(admin_password), existing_admin["id"]),
            )
        else:
            connection.execute(
                """INSERT INTO users
                (first_name, last_name, document_type, document_number, address, phone,
                email, password_hash, role, active, created_at)
                VALUES ('Administrador', 'Panel', 'N/A', ?, 'Administración', '0000000000',
                        ?, ?, 'superadmin', TRUE, ?)""",
                (
                    document_number,
                    admin_email,
                    hash_password(admin_password),
                    datetime.now(timezone.utc).isoformat(),
                ),
            )
        connection.commit()

    connection.close()


@app.get("/health")
def health_check():
    connection = get_database()
    try:
        connection.execute("SELECT 1")
    finally:
        connection.close()
    return {"status": "ok"}


@app.post("/auth/register")
def register(data: RegisterRequest):
    # Guarda un nuevo cliente en la base de datos.
    connection = get_database()
    exists = connection.execute(
        "SELECT id FROM users WHERE email = ? OR document_number = ?",
        (data.email.lower(), data.documentNumber),
    ).fetchone()
    if exists:
        connection.close()
        raise HTTPException(status_code=409, detail="El correo o documento ya están registrados")
    connection.execute(
        """INSERT INTO users
        (first_name, last_name, document_type, document_number, address, phone, email, password_hash, role, active, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'user', TRUE, ?)""",
        (data.firstName, data.lastName, data.documentType, data.documentNumber,
        data.address, data.phone, data.email, hash_password(data.password), datetime.now(timezone.utc).isoformat()),
    )
    connection.commit()
    connection.close()
    return {"message": "Usuario registrado"}


@app.post("/auth/login")
def login(data: LoginRequest):
    # Busca al usuario y verifica su correo y contraseña.
    connection = get_database()
    user = connection.execute("SELECT * FROM users WHERE email = ?", (data.email,)).fetchone()
    connection.close()
    if not user or not user["active"] or not verify_password(data.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Correo o contraseña incorrectos")
    return {
        "access_token": create_token(user["id"], user["password_hash"], data.remember),
        "user": {
            "id": user["id"],
            "firstName": user["first_name"],
            "lastName": user["last_name"],
            "email": user["email"],
            "role": user["role"],
        },
    }


@app.post("/auth/recover")
def recover(data: RecoverRequest, background_tasks: BackgroundTasks):
    try:
        delivery = get_password_reset_delivery()
    except ValueError as error:
        logger.error("Configuración de recuperación inválida: %s", error)
        raise HTTPException(
            status_code=503,
            detail="El servicio de recuperación no está configurado correctamente",
        ) from error

    now = datetime.now(timezone.utc)
    now_text = now.isoformat()
    connection = get_database()
    connection.execute(
        "DELETE FROM password_reset_tokens WHERE expires_at <= ? OR used_at IS NOT NULL",
        (now_text,),
    )
    user = connection.execute(
        "SELECT id, email FROM users WHERE email = ? AND active = TRUE",
        (data.email,),
    ).fetchone()
    if user:
        cooldown_start = (now - timedelta(seconds=60)).isoformat()
        recent_request = connection.execute(
            "SELECT id FROM password_reset_tokens WHERE user_id = ? AND created_at > ?",
            (user["id"], cooldown_start),
        ).fetchone()
        if not recent_request:
            token = secrets.token_urlsafe(32)
            token_hash = hashlib.sha256(token.encode()).hexdigest()
            connection.execute(
                "DELETE FROM password_reset_tokens WHERE user_id = ?",
                (user["id"],),
            )
            connection.execute(
                """INSERT INTO password_reset_tokens
                (user_id, token_hash, created_at, expires_at)
                VALUES (?, ?, ?, ?)""",
                (
                    user["id"],
                    token_hash,
                    now_text,
                    (now + timedelta(minutes=30)).isoformat(),
                ),
            )
            if delivery["mode"] == "console":
                background_tasks.add_task(
                    log_password_reset_link,
                    user["id"],
                    token,
                    delivery["frontend_url"],
                )
            else:
                background_tasks.add_task(
                    send_password_reset_email,
                    user["email"],
                    token,
                    token_hash,
                    user["id"],
                    delivery["resend_settings"],
                )
    connection.commit()
    connection.close()
    message = (
        "Si la cuenta existe, revisa la terminal local del backend para abrir el enlace de recuperación."
        if delivery["mode"] == "console"
        else "Si el correo existe, recibirás instrucciones de recuperación"
    )
    return {"message": message}


@app.post("/auth/reset-password")
def reset_password(data: ResetPasswordRequest):
    token_hash = hashlib.sha256(data.token.encode()).hexdigest()
    now_text = datetime.now(timezone.utc).isoformat()
    connection = get_database()
    token_claim = connection.execute(
        """UPDATE password_reset_tokens SET used_at = ?
        WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?""",
        (now_text, token_hash, now_text),
    )
    if token_claim.rowcount != 1:
        connection.close()
        raise HTTPException(status_code=400, detail="El enlace no es válido o ha vencido. Solicita uno nuevo.")

    reset = connection.execute(
        "SELECT user_id FROM password_reset_tokens WHERE token_hash = ?",
        (token_hash,),
    ).fetchone()
    if not reset:
        connection.close()
        raise HTTPException(status_code=400, detail="El enlace no es válido o ha vencido. Solicita uno nuevo.")
    connection.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        (hash_password(data.password), reset["user_id"]),
    )
    connection.execute(
        "DELETE FROM password_reset_tokens WHERE user_id = ?",
        (reset["user_id"],),
    )
    connection.commit()
    connection.close()
    return {"message": "La contraseña se restableció correctamente"}


@app.post("/contact")
def submit_contact_message(data: ContactRequest):
    try:
        smtp_settings = get_smtp_settings()
    except ValueError as error:
        logger.error("Configuración SMTP inválida: %s", error)
        raise HTTPException(status_code=503, detail="El servicio de contacto no está configurado correctamente")
    if not smtp_settings:
        raise HTTPException(status_code=503, detail="El servicio de contacto no está configurado")

    recipient = os.getenv("CONTACT_EMAIL", "").strip() or os.getenv("ADMIN_EMAIL", "").strip()
    if not recipient or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", recipient):
        raise HTTPException(status_code=503, detail="No hay un correo de contacto configurado")

    message = EmailMessage()
    message["Subject"] = "Nuevo mensaje desde el formulario de contacto"
    message["From"] = smtp_settings["sender"]
    message["To"] = recipient
    message["Reply-To"] = data.email
    message.set_content(
        f"Nombre: {data.name}\n"
        f"Correo para responder: {data.email}\n"
        f"Asunto: {data.subject}\n\n"
        f"{data.message}"
    )
    try:
        deliver_smtp_message(message, smtp_settings)
    except (OSError, smtplib.SMTPException):
        logger.exception("No se pudo enviar un mensaje desde el formulario de contacto")
        raise HTTPException(status_code=503, detail="No se pudo enviar el mensaje. Intenta de nuevo más tarde")

    return {"message": "Tu mensaje fue enviado correctamente"}


@app.get("/admin/summary")
def admin_summary(user=Depends(require_admin)):
    connection = get_database()
    rows = connection.execute(
        "SELECT role, active, COUNT(*) AS count FROM users GROUP BY role, active"
    ).fetchall()
    connection.close()
    summary = {"total": 0, "active": 0, "inactive": 0, "administrators": 0, "roles": {}}
    for row in rows:
        count = row["count"]
        summary["total"] += count
        summary["active" if row["active"] else "inactive"] += count
        summary["roles"][row["role"]] = summary["roles"].get(row["role"], 0) + count
        if row["role"] in ("admin", "superadmin"):
            summary["administrators"] += count
    return summary


@app.get("/services")
def list_services(credentials: HTTPAuthorizationCredentials | None = Depends(optional_security)):
    if credentials:
        user = current_user(credentials)
        if user["role"] == "editor":
            require_service_permission(user, "view")
    connection = get_database()
    rows = connection.execute(
        """
        SELECT id, destination, category, title, description, duration, price, image_index, image_url
        FROM services ORDER BY id
        """
    ).fetchall()
    connection.close()
    return [
        {
            "id": row["id"],
            "destination": row["destination"],
            "category": row["category"],
            "title": row["title"],
            "description": row["description"],
            "duration": row["duration"],
            "price": row["price"],
            "priceCop": parse_service_price(row["price"]),
            "imageIndex": row["image_index"],
            "imageUrl": row["image_url"],
        }
        for row in rows
    ]


def parse_service_price(price, require_valid=False):
    digits = re.sub(r"\D", "", str(price))
    amount = int(digits) if digits else None
    if amount is None or not 1 <= amount <= 1_000_000_000:
        if require_valid:
            raise HTTPException(
                status_code=409,
                detail="Este servicio no tiene un precio numérico válido para compra en línea",
            )
        return None
    return amount


def product_to_dict(row):
    return {
        "id": row["id"],
        "name": row["name"],
        "category": row["category"],
        "description": row["description"],
        "priceCop": row["price_cop"],
        "stock": row["stock"],
        "imageIndex": row["image_index"],
        "active": bool(row["active"]),
    }


@app.get("/products")
def list_products(q: str | None = None, category: str | None = None):
    connection = get_database()
    expire_pending_reservations(connection)
    rows = connection.execute(
        "SELECT id, name, category, description, price_cop, stock, image_index, active "
        "FROM products WHERE active = TRUE ORDER BY id"
    ).fetchall()
    connection.close()
    products = [product_to_dict(row) for row in rows]
    if category and category.strip().lower() != "todas":
        products = [
            item for item in products
            if item["category"].lower() == category.strip().lower()
        ]
    if q and q.strip():
        term = q.strip().casefold()
        products = [
            item for item in products
            if term in item["name"].casefold()
            or term in item["description"].casefold()
            or term in item["category"].casefold()
        ]
    return products


@app.get("/products/{product_id}")
def get_product(product_id: int):
    connection = get_database()
    row = connection.execute(
        """
        SELECT id, name, category, description, price_cop, stock, image_index, active
        FROM products WHERE id = ? AND active = TRUE
        """,
        (product_id,),
    ).fetchone()
    connection.close()
    if not row:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return product_to_dict(row)


@app.get("/admin/products")
def admin_list_products(user=Depends(require_admin)):
    connection = get_database()
    rows = connection.execute(
        """
        SELECT id, name, category, description, price_cop, stock, image_index, active
        FROM products ORDER BY id
        """
    ).fetchall()
    connection.close()
    return [product_to_dict(row) for row in rows]


@app.post("/products")
def create_product(data: ProductRequest, user=Depends(require_admin)):
    now = datetime.now(timezone.utc).isoformat()
    connection = get_database()
    query = """
        INSERT INTO products
        (name, category, description, price_cop, stock, image_index, active, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    """
    if DATABASE_URL:
        query += " RETURNING id"
    result = connection.execute(
        query,
        (
            data.name,
            data.category,
            data.description,
            data.priceCop,
            data.stock,
            data.imageIndex,
            data.active,
            now,
            now,
        ),
    )
    connection.commit()
    product_id = result.fetchone()["id"] if DATABASE_URL else result.lastrowid
    connection.close()
    return {"id": product_id, "message": "Producto creado"}


@app.patch("/products/{product_id}")
def update_product(product_id: int, data: ProductRequest, user=Depends(require_admin)):
    connection = get_database()
    result = connection.execute(
        """
        UPDATE products
        SET name = ?, category = ?, description = ?, price_cop = ?, stock = ?,
            image_index = ?, active = ?, updated_at = ?
        WHERE id = ?
        """,
        (
            data.name,
            data.category,
            data.description,
            data.priceCop,
            data.stock,
            data.imageIndex,
            data.active,
            datetime.now(timezone.utc).isoformat(),
            product_id,
        ),
    )
    connection.commit()
    connection.close()
    if not result.rowcount:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return {"message": "Producto actualizado"}


@app.delete("/products/{product_id}")
def deactivate_product(product_id: int, user=Depends(require_admin)):
    connection = get_database()
    result = connection.execute(
        """
        UPDATE products SET active = FALSE, updated_at = ?
        WHERE id = ? AND active = TRUE
        """,
        (datetime.now(timezone.utc).isoformat(), product_id),
    )
    connection.commit()
    connection.close()
    if not result.rowcount:
        raise HTTPException(status_code=404, detail="Producto no encontrado")
    return {"message": "Producto desactivado"}


@app.get("/services/{service_id}")
def get_service(service_id: int):
    connection = get_database()
    row = connection.execute(
        """
        SELECT id, destination, category, title, description, duration, price, image_index, image_url
        FROM services WHERE id = ?
        """,
        (service_id,),
    ).fetchone()
    connection.close()
    if not row:
        raise HTTPException(status_code=404, detail="Servicio no encontrado")
    return {
        "id": row["id"],
        "destination": row["destination"],
        "category": row["category"],
        "title": row["title"],
        "description": row["description"],
        "duration": row["duration"],
        "price": row["price"],
        "priceCop": parse_service_price(row["price"]),
        "imageIndex": row["image_index"],
        "imageUrl": row["image_url"],
    }


def order_items_for(connection, order_id):
    rows = connection.execute(
        """
        SELECT id, item_type, item_id, item_name, unit_price_cop, quantity
        FROM order_items WHERE order_id = ? ORDER BY id
        """,
        (order_id,),
    ).fetchall()
    return [
        {
            "id": row["id"],
            "itemType": row["item_type"],
            "itemId": row["item_id"],
            "name": row["item_name"],
            "unitPriceCop": row["unit_price_cop"],
            "quantity": row["quantity"],
            "lineTotalCop": row["unit_price_cop"] * row["quantity"],
        }
        for row in rows
    ]


def order_to_dict(connection, row, include_customer=False):
    result = {
        "id": row["id"],
        "reference": row["reference"],
        "items": order_items_for(connection, row["id"]),
        "subtotalCop": row["subtotal_cop"],
        "shippingCop": row["shipping_cop"],
        "totalCop": row["total_cop"],
        "status": row["status"],
        "paymentStatus": row["payment_status"],
        "paymentProvider": row["payment_provider"],
        "paymentUrl": row["payment_url"],
        "createdAt": row["created_at"],
        "updatedAt": row["updated_at"],
        "deliveryAddress": row["delivery_address"],
        "city": row["city"],
        "department": row["department"],
    }
    if include_customer:
        result.update(
            {
                "userId": row["user_id"],
                "customerName": row["customer_name"],
                "customerEmail": row["customer_email"],
                "customerPhone": row["customer_phone"],
            }
        )
    return result


def release_order_inventory(connection, order, payment_status="CANCELLED"):
    if order["payment_status"] == "APPROVED":
        return
    if order["inventory_reserved"]:
        rows = connection.execute(
            "SELECT item_id, quantity FROM order_items "
            "WHERE order_id = ? AND item_type = 'product'",
            (order["id"],),
        ).fetchall()
        for row in rows:
            connection.execute(
                "UPDATE products SET stock = stock + ?, updated_at = ? WHERE id = ?",
                (row["quantity"], datetime.now(timezone.utc).isoformat(), row["item_id"]),
            )
    now = datetime.now(timezone.utc).isoformat()
    connection.execute(
        """
        UPDATE orders SET inventory_reserved = FALSE, status = 'cancelled',
        payment_status = ?, updated_at = ? WHERE id = ?
        """,
        (payment_status, now, order["id"]),
    )


def expire_pending_reservations(connection):
    now = datetime.now(timezone.utc)
    rows = connection.execute(
        """
        SELECT * FROM orders
        WHERE inventory_reserved = TRUE AND payment_status = 'PENDING'
            AND reservation_expires_at IS NOT NULL
        """
    ).fetchall()
    expired = 0
    for order in rows:
        if datetime.fromisoformat(order["reservation_expires_at"]) <= now:
            release_order_inventory(connection, order)
            expired += 1
    if expired:
        connection.commit()


@app.post("/orders")
def create_order(data: OrderCreateRequest, user=Depends(current_user)):
    quantities = {}
    for item in data.items:
        key = (item.itemId, item.planType)
        quantities[key] = quantities.get(key, 0) + item.quantity
        if quantities[key] > 100:
            raise HTTPException(status_code=422, detail="La cantidad máxima por artículo es 100")

    connection = get_database()
    resolved_items = []
    try:
        expire_pending_reservations(connection)
        for (item_id, plan_type), quantity in quantities.items():
            row = connection.execute(
                "SELECT id, title, price FROM services WHERE id = ?",
                (item_id,),
            ).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Uno de los servicios ya no está disponible")
            price = parse_service_price(row["price"], require_valid=True)
            discount = {"individual": 0, "couple": 10, "home": 30}[plan_type]
            discounted_price = (price * (100 - discount) + 50) // 100
            plan_name = {"individual": "individual", "couple": "pareja", "home": "hogar"}[plan_type]
            resolved_items.append(
                {
                    "type": "service",
                    "id": item_id,
                    "name": f"{row['title']} (Plan {plan_name}, {quantity} boletos)",
                    "price": discounted_price,
                    "quantity": quantity,
                }
            )

        subtotal = sum(item["price"] * item["quantity"] for item in resolved_items)
        now = datetime.now(timezone.utc).isoformat()
        reference = f"WR-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{secrets.token_hex(4).upper()}"
        insert = """
            INSERT INTO orders
            (reference, user_id, customer_name, customer_email, customer_phone,
             delivery_address, city, department, subtotal_cop, shipping_cop,
             total_cop, status, payment_status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'pending', 'PENDING', ?, ?)
        """
        if DATABASE_URL:
            insert += " RETURNING id"
        result = connection.execute(
            insert,
            (
                reference,
                user["id"],
                " ".join(data.customerName.split()),
                data.customerEmail,
                " ".join(data.customerPhone.split()),
                data.deliveryAddress.strip() if data.deliveryAddress else None,
                data.city.strip() if data.city else None,
                data.department.strip() if data.department else None,
                subtotal,
                subtotal,
                now,
                now,
            ),
        )
        order_id = result.fetchone()["id"] if DATABASE_URL else result.lastrowid
        for item in resolved_items:
            connection.execute(
                """
                INSERT INTO order_items
                (order_id, item_type, item_id, item_name, unit_price_cop, quantity, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    order_id,
                    item["type"],
                    item["id"],
                    item["name"],
                    item["price"],
                    item["quantity"],
                    now,
                ),
            )
        connection.commit()
        order = connection.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
        response = order_to_dict(connection, order, include_customer=True)
        return response
    except HTTPException:
        connection.rollback()
        raise
    except Exception:
        connection.rollback()
        logger.exception("No se pudo crear el pedido")
        raise HTTPException(status_code=500, detail="No se pudo crear el pedido") from None
    finally:
        connection.close()


@app.get("/orders")
def list_customer_orders(user=Depends(current_user)):
    connection = get_database()
    expire_pending_reservations(connection)
    rows = connection.execute(
        "SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC",
        (user["id"],),
    ).fetchall()
    result = [order_to_dict(connection, row) for row in rows]
    connection.close()
    return result


@app.get("/orders/by-reference/{reference}")
def get_order_by_reference(reference: str, user=Depends(current_user)):
    connection = get_database()
    row = connection.execute(
        "SELECT * FROM orders WHERE reference = ? AND user_id = ?",
        (reference, user["id"]),
    ).fetchone()
    if not row:
        connection.close()
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    response = order_to_dict(connection, row)
    connection.close()
    return response


@app.get("/orders/{order_id}")
def get_customer_order(order_id: int, user=Depends(current_user)):
    connection = get_database()
    row = connection.execute(
        "SELECT * FROM orders WHERE id = ? AND user_id = ?",
        (order_id, user["id"]),
    ).fetchone()
    if not row:
        connection.close()
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    response = order_to_dict(connection, row)
    connection.close()
    return response


@app.get("/admin/orders")
def admin_list_orders(
    q: str | None = None,
    status: str | None = None,
    dateFrom: str | None = None,
    dateTo: str | None = None,
    user=Depends(require_admin),
):
    connection = get_database()
    expire_pending_reservations(connection)
    rows = connection.execute(
        """
        SELECT o.*, u.first_name AS account_first_name, u.last_name AS account_last_name
        FROM orders o JOIN users u ON u.id = o.user_id
        ORDER BY o.created_at DESC
        """
    ).fetchall()
    orders = []
    query = q.strip().casefold() if q else ""
    for row in rows:
        if status and status != "all" and row["status"] != status:
            continue
        if dateFrom and row["created_at"][:10] < dateFrom:
            continue
        if dateTo and row["created_at"][:10] > dateTo:
            continue
        if query and not any(
            query in str(value).casefold()
            for value in (row["reference"], row["customer_name"], row["customer_email"])
        ):
            continue
        order = order_to_dict(connection, row, include_customer=True)
        order["accountName"] = (
            f"{row['account_first_name']} {row['account_last_name']}".strip()
        )
        orders.append(order)
    connection.close()
    return orders


@app.patch("/admin/orders/{order_id}")
def admin_update_order_status(
    order_id: int,
    data: OrderStatusRequest,
    user=Depends(require_admin),
):
    connection = get_database()
    expire_pending_reservations(connection)
    order = connection.execute("SELECT * FROM orders WHERE id = ?", (order_id,)).fetchone()
    if not order:
        connection.close()
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    if data.status == "cancelled" and order["payment_status"] == "APPROVED":
        connection.close()
        raise HTTPException(
            status_code=409,
            detail="El pago ya fue aprobado; procesa el reembolso antes de cancelar este pedido",
        )
    if data.status == "cancelled" and order["payment_status"] == "PENDING" and order["inventory_reserved"]:
        connection.close()
        raise HTTPException(
            status_code=409,
            detail="No se puede cancelar mientras el enlace de pago siga vigente",
        )
    if data.status != "cancelled" and order["payment_status"] != "APPROVED":
        connection.close()
        raise HTTPException(
            status_code=409,
            detail="El pedido solo puede avanzar después de confirmar el pago",
        )
    if data.status == "cancelled":
        release_order_inventory(connection, order)
        connection.execute(
            "UPDATE orders SET status = 'cancelled', updated_at = ? WHERE id = ?",
            (datetime.now(timezone.utc).isoformat(), order_id),
        )
    else:
        connection.execute(
            "UPDATE orders SET status = ?, updated_at = ? WHERE id = ?",
            (data.status, datetime.now(timezone.utc).isoformat(), order_id),
        )
    connection.commit()
    connection.close()
    return {"message": "Estado del pedido actualizado"}


@app.get("/admin/orders/report")
def admin_order_report(dateFrom: str | None = None, dateTo: str | None = None, user=Depends(require_admin)):
    connection = get_database()
    expire_pending_reservations(connection)
    rows = connection.execute(
        """
        SELECT status, payment_status, payment_provider, total_cop, created_at
        FROM orders ORDER BY created_at
        """
    ).fetchall()
    filtered = [
        row for row in rows
        if (not dateFrom or row["created_at"][:10] >= dateFrom)
        and (not dateTo or row["created_at"][:10] <= dateTo)
    ]
    report = {
        "orders": len(filtered),
        "paidOrders": sum(1 for row in filtered if row["payment_status"] == "APPROVED"),
        "revenueCop": sum(
            row["total_cop"]
            for row in filtered
            if row["payment_status"] == "APPROVED" and row["payment_provider"] != "simulated"
        ),
        "pendingPayments": sum(
            1 for row in filtered if row["payment_status"] == "PENDING"
        ),
    }
    connection.close()
    return report


def get_wompi_settings():
    environment = os.getenv("WOMPI_ENV", "sandbox").strip().lower()
    if environment not in {"sandbox", "production"}:
        raise HTTPException(status_code=500, detail="WOMPI_ENV debe ser sandbox o production")
    private_key = os.getenv("WOMPI_PRIVATE_KEY", "").strip()
    events_secret = os.getenv("WOMPI_EVENTS_SECRET", "").strip()
    if not private_key or not events_secret:
        raise HTTPException(
            status_code=503,
            detail="Wompi no está configurado. Define WOMPI_PRIVATE_KEY y WOMPI_EVENTS_SECRET en el entorno del Backend.",
        )
    host = "sandbox.wompi.co" if environment == "sandbox" else "production.wompi.co"
    expected_event_environment = "test" if environment == "sandbox" else "prod"
    return {
        "environment": environment,
        "private_key": private_key,
        "events_secret": events_secret,
        "api_url": f"https://{host}/v1",
        "expected_event_environment": expected_event_environment,
    }


def get_payment_mode():
    mode = os.getenv("PAYMENT_MODE", "wompi").strip().lower()
    if mode not in {"wompi", "simulated"}:
        raise HTTPException(status_code=500, detail="PAYMENT_MODE debe ser wompi o simulated")
    return mode


def create_wompi_payment_link(order, settings):
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:5173").split(",")[0].strip().rstrip("/")
    redirect_url = (
        f"{frontend_url}/pago/resultado?"
        f"reference={quote(order['reference'], safe='')}"
    )
    payload = {
        "name": f"Pedido {order['reference']}",
        "description": f"Compra en Wild & Rooted, pedido {order['reference']}",
        "single_use": True,
        "collect_shipping": False,
        "currency": "COP",
        "amount_in_cents": order["total_cop"] * 100,
        "redirect_url": redirect_url,
        "sku": order["reference"],
        "expires_at": order["reservation_expires_at"].replace("+00:00", "Z"),
    }
    request = Request(
        f"{settings['api_url']}/payment_links",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {settings['private_key']}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urlopen(request, timeout=20) as response:
            result = json.loads(response.read().decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError):
        logger.exception("Wompi devolvió una respuesta no válida al crear el link")
        raise HTTPException(
            status_code=502,
            detail="Wompi devolvió una respuesta no válida. No se pudo iniciar el pago.",
        ) from None
    except HTTPError as error:
        logger.warning("Wompi rechazó la creación del link: HTTP %s", error.code)
        raise HTTPException(
            status_code=502,
            detail="Wompi no pudo iniciar el pago. No se realizó ningún cobro.",
        ) from error
    except (URLError, TimeoutError):
        logger.exception("No fue posible conectar con Wompi")
        raise HTTPException(
            status_code=502,
            detail="No fue posible conectar con Wompi. Intenta nuevamente.",
        ) from None

    if not isinstance(result, dict):
        raise HTTPException(status_code=502, detail="Wompi devolvió una respuesta no válida")
    response_data = result.get("data")
    link_id = response_data.get("id") if isinstance(response_data, dict) else None
    if not isinstance(link_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", link_id):
        raise HTTPException(status_code=502, detail="Wompi devolvió un link de pago no válido")
    return link_id, f"https://checkout.wompi.co/l/{quote(link_id, safe='')}"


@app.post("/payments")
def start_payment(data: PaymentRequest, user=Depends(current_user)):
    payment_mode = get_payment_mode()
    connection = get_database()
    expire_pending_reservations(connection)
    order_query = "SELECT * FROM orders WHERE id = ? AND user_id = ?"
    if DATABASE_URL:
        order_query += " FOR UPDATE"
    else:
        connection.execute("BEGIN IMMEDIATE")
    order = connection.execute(order_query, (data.orderId, user["id"])).fetchone()
    if not order:
        connection.close()
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    if order["payment_status"] == "APPROVED":
        connection.close()
        raise HTTPException(status_code=409, detail="Este pedido ya fue pagado")
    if order["status"] == "cancelled":
        connection.close()
        raise HTTPException(status_code=409, detail="Este pedido fue cancelado")
    if payment_mode == "wompi" and order["payment_url"] and order["payment_status"] == "PENDING":
        response = {
            "orderId": order["id"],
            "reference": order["reference"],
            "paymentUrl": order["payment_url"],
            "paymentStatus": order["payment_status"],
        }
        connection.close()
        return response
    if payment_mode == "simulated":
        now_text = datetime.now(timezone.utc).isoformat()
        try:
            item_rows = connection.execute(
                "SELECT item_id, quantity FROM order_items "
                "WHERE order_id = ? AND item_type = 'product'",
                (order["id"],),
            ).fetchall()
            if not order["inventory_reserved"]:
                for item in item_rows:
                    updated = connection.execute(
                        """
                        UPDATE products SET stock = stock - ?, updated_at = ?
                        WHERE id = ? AND active = TRUE AND stock >= ?
                        """,
                        (item["quantity"], now_text, item["item_id"], item["quantity"]),
                    )
                    if updated.rowcount != 1:
                        raise HTTPException(
                            status_code=409,
                            detail="Un producto del pedido se agotó antes de completar el pago",
                        )
            connection.execute(
                """
                UPDATE orders SET payment_status = 'APPROVED', status = 'confirmed',
                    payment_provider = 'simulated', payment_link_id = NULL, payment_url = NULL,
                    inventory_reserved = TRUE, reservation_expires_at = NULL, updated_at = ?
                WHERE id = ?
                """,
                (now_text, order["id"]),
            )
            payment = connection.execute(
                "SELECT id FROM payments WHERE order_id = ?",
                (order["id"],),
            ).fetchone()
            if payment:
                connection.execute(
                    """
                    UPDATE payments SET provider = 'simulated', provider_link_id = NULL,
                        provider_transaction_id = NULL, status = 'APPROVED',
                        amount_in_cents = ?, currency = 'COP', updated_at = ?
                    WHERE order_id = ?
                    """,
                    (order["total_cop"] * 100, now_text, order["id"]),
                )
            else:
                connection.execute(
                    """
                    INSERT INTO payments
                    (order_id, provider, status, amount_in_cents, currency, created_at, updated_at)
                    VALUES (?, 'simulated', 'APPROVED', ?, 'COP', ?, ?)
                    """,
                    (order["id"], order["total_cop"] * 100, now_text, now_text),
                )
            connection.commit()
        except HTTPException:
            connection.rollback()
            connection.close()
            raise
        except Exception:
            connection.rollback()
            logger.exception("No se pudo completar el pago simulado del pedido %s", order["id"])
            connection.close()
            raise HTTPException(status_code=500, detail="No se pudo completar el pago simulado") from None
        connection.close()
        return {
            "orderId": order["id"],
            "reference": order["reference"],
            "paymentStatus": "APPROVED",
            "paymentProvider": "simulated",
            "simulated": True,
        }
    try:
        settings = get_wompi_settings()
    except HTTPException:
        connection.close()
        raise

    now = datetime.now(timezone.utc)
    if order["inventory_reserved"] and order["reservation_expires_at"]:
        expires_at = datetime.fromisoformat(order["reservation_expires_at"])
        if expires_at <= now:
            release_order_inventory(connection, order)
            connection.commit()
            connection.close()
            raise HTTPException(status_code=409, detail="La reserva de existencias venció. Crea un pedido nuevo.")
        if not order["payment_url"]:
            connection.close()
            raise HTTPException(
                status_code=409,
                detail="El enlace de pago se está preparando. Espera un momento e inténtalo de nuevo.",
            )

    try:
        item_rows = connection.execute(
            "SELECT item_id, quantity FROM order_items "
            "WHERE order_id = ? AND item_type = 'product'",
            (order["id"],),
        ).fetchall()
        if not order["inventory_reserved"]:
            for item in item_rows:
                updated = connection.execute(
                    """
                    UPDATE products SET stock = stock - ?, updated_at = ?
                    WHERE id = ? AND active = TRUE AND stock >= ?
                    """,
                    (
                        item["quantity"],
                        now.isoformat(),
                        item["item_id"],
                        item["quantity"],
                    ),
                )
                if updated.rowcount != 1:
                    raise HTTPException(
                        status_code=409,
                        detail="Un producto del pedido se agotó antes de iniciar el pago",
                    )
            expires_at = (now + timedelta(minutes=30)).isoformat()
            connection.execute(
                """
                UPDATE orders SET inventory_reserved = TRUE, reservation_expires_at = ?,
                    payment_provider = 'wompi', updated_at = ?
                WHERE id = ?
                """,
                (expires_at, now.isoformat(), order["id"]),
            )
        connection.commit()
        order_for_payment = dict(order)
        order_for_payment["reservation_expires_at"] = (
            (now + timedelta(minutes=30)).isoformat()
            if not order["inventory_reserved"]
            else order["reservation_expires_at"]
        )
    except HTTPException:
        connection.rollback()
        connection.close()
        raise
    except Exception:
        connection.rollback()
        connection.close()
        logger.exception("No se pudieron reservar existencias para el pago")
        raise HTTPException(status_code=500, detail="No se pudo reservar el inventario") from None
    connection.close()

    try:
        link_id, payment_url = create_wompi_payment_link(order_for_payment, settings)
    except HTTPException:
        cleanup = get_database()
        fresh_order = cleanup.execute("SELECT * FROM orders WHERE id = ?", (order["id"],)).fetchone()
        if fresh_order:
            release_order_inventory(cleanup, fresh_order, payment_status="ERROR")
            cleanup.commit()
        cleanup.close()
        raise

    now_text = datetime.now(timezone.utc).isoformat()
    connection = get_database()
    try:
        connection.execute(
            """
            UPDATE orders SET payment_link_id = ?, payment_url = ?, payment_provider = 'wompi',
                payment_status = 'PENDING', updated_at = ? WHERE id = ?
            """,
            (link_id, payment_url, now_text, order["id"]),
        )
        payment = connection.execute(
            "SELECT id FROM payments WHERE order_id = ?",
            (order["id"],),
        ).fetchone()
        if payment:
            connection.execute(
                """
                UPDATE payments SET provider_link_id = ?, status = 'PENDING',
                    amount_in_cents = ?, updated_at = ? WHERE order_id = ?
                """,
                (link_id, order["total_cop"] * 100, now_text, order["id"]),
            )
        else:
            connection.execute(
                """
                INSERT INTO payments
                (order_id, provider, provider_link_id, status, amount_in_cents, currency, created_at, updated_at)
                VALUES (?, 'wompi', ?, 'PENDING', ?, 'COP', ?, ?)
                """,
                (order["id"], link_id, order["total_cop"] * 100, now_text, now_text),
            )
        connection.commit()
    except Exception:
        connection.rollback()
        logger.exception("No se pudo guardar el enlace de pago en el pedido %s", order["id"])
        connection.close()
        cleanup = get_database()
        fresh_order = cleanup.execute("SELECT * FROM orders WHERE id = ?", (order["id"],)).fetchone()
        if fresh_order:
            release_order_inventory(cleanup, fresh_order, payment_status="ERROR")
            cleanup.commit()
        cleanup.close()
        raise HTTPException(
            status_code=500,
            detail="Wompi creó el enlace, pero no se pudo guardar el pedido. Inicia un nuevo pedido.",
        ) from None
    connection.close()
    return {
        "orderId": order["id"],
        "reference": order["reference"],
        "paymentUrl": payment_url,
        "paymentStatus": "PENDING",
    }


@app.get("/payments/{order_id}")
def get_payment_status(order_id: int, user=Depends(current_user)):
    connection = get_database()
    row = connection.execute(
        "SELECT id, reference, status, payment_status, payment_url, total_cop "
        "FROM orders WHERE id = ? AND user_id = ?",
        (order_id, user["id"]),
    ).fetchone()
    connection.close()
    if not row:
        raise HTTPException(status_code=404, detail="Pedido no encontrado")
    return {
        "orderId": row["id"],
        "reference": row["reference"],
        "orderStatus": row["status"],
        "paymentStatus": row["payment_status"],
        "paymentProvider": row["payment_provider"],
        "paymentUrl": row["payment_url"],
        "totalCop": row["total_cop"],
    }


def nested_event_value(data, property_path):
    value = data
    for segment in property_path.split("."):
        if not isinstance(value, dict) or segment not in value:
            raise HTTPException(status_code=400, detail="La firma de Wompi referencia datos inexistentes")
        value = value[segment]
    if value is None:
        raise HTTPException(status_code=400, detail="La firma de Wompi contiene un valor vacío")
    return str(value)


def verify_wompi_event(event, header_checksum, settings):
    signature = event.get("signature")
    properties = signature.get("properties") if isinstance(signature, dict) else None
    checksum = signature.get("checksum") if isinstance(signature, dict) else None
    timestamp = event.get("timestamp")
    data = event.get("data")
    if (
        not isinstance(properties, list)
        or not properties
        or not all(isinstance(item, str) for item in properties)
        or not isinstance(checksum, str)
        or type(timestamp) is not int
        or not isinstance(data, dict)
    ):
        raise HTTPException(status_code=400, detail="Evento de Wompi incompleto")
    payload = "".join(nested_event_value(data, item) for item in properties)
    payload += str(timestamp) + settings["events_secret"]
    expected = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    if not hmac.compare_digest(expected.lower(), checksum.lower()):
        raise HTTPException(status_code=401, detail="Firma de evento de Wompi inválida")
    if header_checksum and not hmac.compare_digest(expected.lower(), header_checksum.lower()):
        raise HTTPException(status_code=401, detail="Checksum de Wompi inválido")
    if event.get("environment") != settings["expected_event_environment"]:
        raise HTTPException(status_code=400, detail="El ambiente del evento no coincide con Wompi")


@app.post("/payments/wompi/webhook")
async def wompi_webhook(request: FastAPIRequest):
    settings = get_wompi_settings()
    try:
        event = await request.json()
    except (json.JSONDecodeError, ValueError):
        raise HTTPException(status_code=400, detail="El evento de Wompi no contiene JSON válido") from None
    if not isinstance(event, dict):
        raise HTTPException(status_code=400, detail="El evento de Wompi no es válido")
    if event.get("event") != "transaction.updated":
        return {"message": "Evento ignorado"}

    verify_wompi_event(event, request.headers.get("X-Event-Checksum"), settings)
    transaction = (event.get("data") or {}).get("transaction")
    if not isinstance(transaction, dict):
        raise HTTPException(status_code=400, detail="Evento de transacción incompleto")
    link_id = transaction.get("payment_link_id")
    if not isinstance(link_id, str) or not link_id:
        raise HTTPException(status_code=400, detail="El evento no identifica el link de pago")
    status_map = {
        "PENDING": "PENDING",
        "APPROVED": "APPROVED",
        "DECLINED": "DECLINED",
        "ERROR": "ERROR",
        "VOIDED": "CANCELLED",
    }
    payment_status = status_map.get(str(transaction.get("status", "")).upper())
    if not payment_status:
        return {"message": "Estado de transacción ignorado"}
    connection = get_database()
    order = connection.execute(
        "SELECT * FROM orders WHERE payment_link_id = ?",
        (link_id,),
    ).fetchone()
    if not order:
        connection.close()
        raise HTTPException(status_code=404, detail="Pedido asociado al pago no encontrado")
    if (
        transaction.get("currency") != "COP"
        or transaction.get("amount_in_cents") != order["total_cop"] * 100
    ):
        connection.close()
        raise HTTPException(status_code=400, detail="El monto notificado no coincide con el pedido")

    now = datetime.now(timezone.utc).isoformat()
    current_status = order["payment_status"]
    if current_status == "APPROVED":
        effective_status = "APPROVED"
    elif current_status in {"DECLINED", "ERROR", "CANCELLED"} and payment_status == "PENDING":
        effective_status = current_status
    else:
        effective_status = payment_status

    if current_status != effective_status:
        if effective_status == "APPROVED":
            connection.execute(
                """
                UPDATE orders SET payment_status = 'APPROVED',
                    status = CASE WHEN status = 'pending' THEN 'confirmed' ELSE status END,
                    updated_at = ? WHERE id = ?
                """,
                (now, order["id"]),
            )
        elif effective_status in {"DECLINED", "ERROR", "CANCELLED"}:
            release_order_inventory(connection, order, payment_status=effective_status)
        else:
            connection.execute(
                "UPDATE orders SET payment_status = 'PENDING', updated_at = ? WHERE id = ?",
                (now, order["id"]),
            )
    connection.execute(
        """
        UPDATE payments SET provider_transaction_id = ?, status = ?, updated_at = ?
        WHERE order_id = ?
        """,
        (
            transaction.get("id"),
            effective_status,
            now,
            order["id"],
        ),
    )
    connection.commit()
    connection.close()
    return {"message": "Evento de Wompi procesado"}


def call_gemini(message, history, services):
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="El asistente no está disponible porque falta configurar GEMINI_API_KEY",
        )

    model = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite").strip()
    if not re.fullmatch(r"[A-Za-z0-9._-]+", model):
        raise HTTPException(status_code=500, detail="GEMINI_MODEL no es válido")

    catalog = "\n".join(
        (
            f"- {service['title']}: {service['description']} "
            f"Destino: {service['destination']}. Categoría: {service['category']}. "
            f"Duración: {service['duration']}. Precio: {service['price']}."
        )
        for service in services
    ) or "- No hay servicios registrados."

    system_prompt = (
        "Eres el asistente virtual de Wild & Rooted, una empresa colombiana de "
        "turismo de naturaleza. Responde siempre en español claro y breve. "
        "Usa únicamente el contexto proporcionado y no inventes disponibilidad, "
        "precios, datos de contacto ni políticas. "
        "Horario: lunes a sábado de 8:00 a. m. a 6:00 p. m.; domingo cerrado. "
        "Atención: contacto@naturalezaviva.com y +57 300 000 0000. "
        "Ubicación: Medellín, Colombia. Métodos de pago: la pasarela de pagos "
        "electrónicos se habilitará para compras en línea; actualmente no confirmes "
        "pagos ni estados de pedidos. "
        "Para una compra, orienta a consultar el servicio y completar el formulario "
        "de contacto. Si preguntan por pedidos reales, indica que deben iniciar "
        "sesión para consultar su historial; no inventes estados.\n\n"
        f"CATÁLOGO ACTUAL:\n{catalog}"
    )

    contents = [{"role": "user", "parts": [{"text": system_prompt}]}]
    for item in history[-10:]:
        if not isinstance(item, dict):
            continue
        role = "model" if item.get("role") == "assistant" else "user"
        text = str(item.get("text", "")).strip()
        if text:
            contents.append({"role": role, "parts": [{"text": text[:2000]}]})
    contents.append({"role": "user", "parts": [{"text": message}]})

    payload = json.dumps({"contents": contents}).encode("utf-8")
    endpoint = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{quote(model, safe='')} :generateContent"
    ).replace(" :generateContent", ":generateContent")
    url = f"{endpoint}?key={quote(api_key, safe='')}"
    request = Request(
        url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urlopen(request, timeout=20) as response:
            result = json.loads(response.read().decode("utf-8"))
    except HTTPError as error:
        logger.warning("Gemini rechazó la solicitud: HTTP %s", error.code)
        raise HTTPException(
            status_code=502,
            detail="El asistente no pudo procesar la consulta en este momento",
        ) from error
    except (URLError, TimeoutError):
        logger.exception("No fue posible conectar con Gemini")
        raise HTTPException(
            status_code=502,
            detail="No fue posible conectar con el asistente",
        ) from None

    candidates = result.get("candidates") or []
    if not candidates:
        raise HTTPException(status_code=502, detail="El asistente no generó una respuesta")
    parts = candidates[0].get("content", {}).get("parts") or []
    answer = " ".join(
        str(part["text"]).strip()
        for part in parts
        if isinstance(part, dict) and part.get("text")
    ).strip()
    if not answer:
        raise HTTPException(status_code=502, detail="El asistente no generó una respuesta")
    return answer


class ChatbotRequest(BaseModel):
    message: str = Field(min_length=2, max_length=2000)
    history: list[dict] = Field(default_factory=list, max_length=12)

    @field_validator("message")
    @classmethod
    def normalize_chatbot_message(cls, value):
        value = " ".join(value.split())
        if not value:
            raise ValueError("El mensaje no puede estar vacío")
        return value


@app.post("/chatbot")
def chatbot(data: ChatbotRequest, user=Depends(current_user)):
    connection = get_database()
    rows = connection.execute(
        """
        SELECT title, description, destination, category, duration, price
        FROM services ORDER BY id
        """
    ).fetchall()
    connection.close()
    services = [
        {
            "title": row["title"],
            "description": row["description"],
            "destination": row["destination"],
            "category": row["category"],
            "duration": row["duration"],
            "price": row["price"],
        }
        for row in rows
    ]
    answer = call_gemini(data.message, data.history, services)
    return {"reply": answer}


@app.post("/services/images")
def upload_service_image(
    data: ServiceImageUploadRequest,
    user=Depends(current_user),
):
    if user["role"] not in ("admin", "superadmin", "editor"):
        raise HTTPException(status_code=403, detail="No tienes autorización")
    if user["role"] == "editor":
        connection = get_database()
        permissions = get_user_service_permissions(connection, user["id"])
        connection.close()
        if not {"create", "edit"}.intersection(permissions):
            raise HTTPException(status_code=403, detail="No tienes permiso para cargar imágenes")

    header, separator, encoded_image = data.imageData.partition(",")
    if not separator:
        raise HTTPException(status_code=400, detail="El archivo de imagen no es válido")
    image_types = {
        "data:image/jpeg;base64": ("jpg", lambda content: content.startswith(b"\xff\xd8\xff")),
        "data:image/png;base64": (
            "png",
            lambda content: content.startswith(b"\x89PNG\r\n\x1a\n"),
        ),
        "data:image/webp;base64": (
            "webp",
            lambda content: len(content) >= 12
            and content[:4] == b"RIFF"
            and content[8:12] == b"WEBP",
        ),
    }
    image_type = image_types.get(header)
    if not image_type:
        raise HTTPException(status_code=400, detail="Usa una imagen JPG, PNG o WebP")
    try:
        image_bytes = base64.b64decode(encoded_image, validate=True)
    except (ValueError, base64.binascii.Error) as error:
        raise HTTPException(status_code=400, detail="El archivo de imagen no es válido") from error
    if not image_bytes or len(image_bytes) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="La imagen debe pesar 5 MB o menos")
    extension, is_valid_image = image_type
    if not is_valid_image(image_bytes):
        raise HTTPException(status_code=400, detail="El contenido no coincide con el formato de imagen")

    SERVICE_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    image_name = f"{uuid.uuid4().hex}.{extension}"
    (SERVICE_UPLOAD_DIR / image_name).write_bytes(image_bytes)
    return {"imageUrl": f"/uploads/services/{image_name}"}


@app.post("/services")
def create_service(data: ServiceRequest, user=Depends(current_user)):
    require_service_permission(user, "create")
    connection = get_database()
    insert_query = """
        INSERT INTO services
        (destination, category, title, description, duration, price, image_index, image_url)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """
    if DATABASE_URL:
        insert_query += " RETURNING id"
    result = connection.execute(
        insert_query,
        (
            data.destination,
            data.category,
            data.title,
            data.description,
            data.duration,
            data.price,
            data.imageIndex,
            data.imageUrl,
        ),
    )
    connection.commit()
    service_id = result.fetchone()["id"] if DATABASE_URL else result.lastrowid
    connection.close()
    return {"id": service_id, "message": "Servicio creado"}


@app.patch("/services/{service_id}")
def update_service(service_id: int, data: ServiceRequest, user=Depends(current_user)):
    require_service_permission(user, "edit")
    connection = get_database()
    result = connection.execute(
        """
        UPDATE services SET destination = ?, category = ?, title = ?, description = ?,
        duration = ?, price = ?, image_index = ?, image_url = ? WHERE id = ?
        """,
        (
            data.destination,
            data.category,
            data.title,
            data.description,
            data.duration,
            data.price,
            data.imageIndex,
            data.imageUrl,
            service_id,
        ),
    )
    connection.commit()
    connection.close()
    if not result.rowcount:
        raise HTTPException(status_code=404, detail="Servicio no encontrado")
    return {"message": "Servicio actualizado"}


@app.delete("/services/{service_id}")
def delete_service(service_id: int, user=Depends(current_user)):
    require_service_permission(user, "delete")
    connection = get_database()
    result = connection.execute("DELETE FROM services WHERE id = ?", (service_id,))
    connection.commit()
    connection.close()
    if not result.rowcount:
        raise HTTPException(status_code=404, detail="Servicio no encontrado")
    return {"message": "Servicio eliminado"}


@app.get("/users/me/service-permissions")
def my_service_permissions(user=Depends(current_user)):
    if user["role"] in ("admin", "superadmin"):
        return list(SERVICE_PERMISSIONS)
    if user["role"] != "editor":
        raise HTTPException(status_code=403, detail="No tienes autorización")
    connection = get_database()
    permissions = get_user_service_permissions(connection, user["id"])
    connection.close()
    return permissions


@app.get("/admin/roles")
def list_roles(user=Depends(require_admin)):
    connection = get_database()
    role_rows = connection.execute(
        "SELECT id, label, description, active FROM roles"
    ).fetchall()
    role_counts = connection.execute(
        "SELECT role, COUNT(*) AS count FROM users GROUP BY role"
    ).fetchall()
    users_by_role = {row["role"]: row["count"] for row in role_counts}
    result = []
    for role_row in role_rows:
        permission_rows = connection.execute(
            """
            SELECT p.name FROM permissions p
            JOIN role_permissions rp ON rp.permission_id = p.id
            WHERE rp.role_id = ?
            """,
            (role_row["id"],),
        ).fetchall()
        result.append({
            "id": role_row["id"],
            "label": role_row["label"],
            "description": role_row["description"],
            "users": users_by_role.get(role_row["id"], 0),
            "permissions": [row["name"] for row in permission_rows],
        })
    connection.close()
    return result


@app.post("/admin/roles")
def create_role(data: RoleRequest, user=Depends(require_admin)):
    if user["role"] != "superadmin":
        raise HTTPException(status_code=403, detail="Solo un superadministrador puede crear roles")
    connection = get_database()
    if connection.execute("SELECT id FROM roles WHERE id = ?", (data.id,)).fetchone():
        connection.close()
        raise HTTPException(status_code=409, detail="Ya existe un rol con ese identificador")
    connection.execute(
        "INSERT INTO roles (id, label, description, active) VALUES (?, ?, ?, 1)",
        (data.id, data.label, data.description),
    )
    for permission in data.permissions:
        connection.execute(
            "INSERT INTO permissions (name) VALUES (?) ON CONFLICT(name) DO NOTHING",
            (permission,),
        )
        permission_row = connection.execute(
            "SELECT id FROM permissions WHERE name = ?", (permission,)
        ).fetchone()
        connection.execute(
            "INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?) "
            "ON CONFLICT(role_id, permission_id) DO NOTHING",
            (data.id, permission_row["id"]),
        )
    connection.commit()
    connection.close()
    return {"message": "Rol creado"}


@app.patch("/admin/roles/{role_id}")
def update_role(role_id: str, data: RoleUpdate, user=Depends(require_admin)):
    if user["role"] != "superadmin":
        raise HTTPException(status_code=403, detail="Solo un superadministrador puede modificar roles")
    connection = get_database()
    target = connection.execute("SELECT id FROM roles WHERE id = ?", (role_id,)).fetchone()
    if not target:
        connection.close()
        raise HTTPException(status_code=404, detail="Rol no encontrado")
    updates = []
    values = []
    if data.label is not None:
        updates.append("label = ?")
        values.append(data.label)
    if data.description is None:
        pass
    else:
        updates.append("description = ?")
        values.append(data.description)
    if updates:
        connection.execute(
            f"UPDATE roles SET {', '.join(updates)} WHERE id = ?",
            (*values, role_id),
        )
    if data.permissions is not None:
        connection.execute("DELETE FROM role_permissions WHERE role_id = ?", (role_id,))
        for permission in data.permissions:
            connection.execute(
                "INSERT INTO permissions (name) VALUES (?) ON CONFLICT(name) DO NOTHING",
                (permission,),
            )
            permission_row = connection.execute(
                "SELECT id FROM permissions WHERE name = ?", (permission,)
            ).fetchone()
            connection.execute(
                "INSERT INTO role_permissions (role_id, permission_id) VALUES (?, ?) "
                "ON CONFLICT(role_id, permission_id) DO NOTHING",
                (role_id, permission_row["id"]),
            )
    connection.commit()
    connection.close()
    return {"message": "Rol actualizado"}


@app.delete("/admin/roles/{role_id}")
def delete_role(role_id: str, user=Depends(require_admin)):
    if user["role"] != "superadmin":
        raise HTTPException(status_code=403, detail="Solo un superadministrador puede eliminar roles")
    if role_id in ("superadmin", "admin", "editor", "user"):
        raise HTTPException(status_code=400, detail="No puedes eliminar los roles base del sistema")
    connection = get_database()
    in_use = connection.execute(
        "SELECT id FROM users WHERE role = ?", (role_id,)
    ).fetchone()
    if in_use:
        connection.close()
        raise HTTPException(status_code=400, detail="No puedes eliminar un rol asignado a cuentas")
    result = connection.execute("DELETE FROM roles WHERE id = ?", (role_id,))
    if result.rowcount:
        connection.execute("DELETE FROM role_permissions WHERE role_id = ?", (role_id,))
        connection.commit()
        connection.close()
        return {"message": "Rol eliminado"}
    connection.close()
    raise HTTPException(status_code=404, detail="Rol no encontrado")


@app.get("/users")
def list_users(user=Depends(require_admin)):
    # Solo administradores pueden consultar las cuentas registradas.
    connection = get_database()
    rows = connection.execute(
        """SELECT id, first_name, last_name, email, phone, role, active, created_at
        FROM users ORDER BY id"""
    ).fetchall()
    result = [
        {
            "id": row["id"],
            "firstName": row["first_name"],
            "lastName": row["last_name"],
            "email": row["email"],
            "phone": row["phone"],
            "role": row["role"],
            "active": bool(row["active"]),
            "createdAt": row["created_at"],
            "servicePermissions": get_user_service_permissions(connection, row["id"])
            if row["role"] == "editor"
            else [],
        }
        for row in rows
    ]
    connection.close()
    return result


@app.patch("/users/{user_id}")
def update_user(user_id: int, data: UserUpdate, user=Depends(require_admin)):
    # Actualiza datos básicos, estado o rol de una cuenta.
    connection = get_database()
    if data.role is not None:
        role_exists = connection.execute(
            "SELECT id FROM roles WHERE id = ?",
            (data.role,),
        ).fetchone()
        if not role_exists:
            connection.close()
            raise HTTPException(status_code=400, detail="El rol seleccionado no existe")
    target = connection.execute(
        "SELECT first_name, last_name, email, phone, role, active FROM users WHERE id = ?",
        (user_id,),
    ).fetchone()
    if not target:
        connection.close()
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if data.active is False and user["id"] == user_id:
        connection.close()
        raise HTTPException(status_code=400, detail="No puedes desactivar tu propia cuenta")
    if target["role"] == "superadmin" and user["role"] != "superadmin":
        connection.close()
        raise HTTPException(status_code=403, detail="Solo un Superadministrador puede modificar esta cuenta")
    if data.role is not None:
        if user["id"] == user_id and data.role != target["role"]:
            connection.close()
            raise HTTPException(status_code=400, detail="No puedes cambiar tu propio rol")
        if data.role == "superadmin" and user["role"] != "superadmin":
            connection.close()
            raise HTTPException(status_code=403, detail="Solo un Superadministrador puede asignar este rol")

    if data.email is not None and data.email != target["email"]:
        existing_email = connection.execute(
            "SELECT id FROM users WHERE email = ? AND id != ?",
            (data.email, user_id),
        ).fetchone()
        if existing_email:
            connection.close()
            raise HTTPException(status_code=409, detail="El correo ya está registrado")

    next_role = data.role if data.role is not None else target["role"]
    next_active = data.active if data.active is not None else bool(target["active"])
    if data.servicePermissions is not None and next_role != "editor":
        connection.close()
        raise HTTPException(status_code=400, detail="Solo los empleados pueden tener permisos de servicios")
    if next_role == "editor" and target["role"] != "editor":
        for permission in SERVICE_PERMISSIONS:
            connection.execute(
                """
                INSERT INTO user_service_permissions (user_id, permission, allowed)
                VALUES (?, ?, TRUE)
                ON CONFLICT(user_id, permission) DO NOTHING
                """,
                (user_id, permission),
            )
    was_administrator = target["role"] in ("admin", "superadmin") and bool(target["active"])
    remains_administrator = next_role in ("admin", "superadmin") and next_active
    if was_administrator and not remains_administrator:
        other_admin = connection.execute(
            """SELECT id FROM users
            WHERE role IN ('admin', 'superadmin') AND active = TRUE AND id != ?""",
            (user_id,),
        ).fetchone()
        if not other_admin:
            connection.close()
            raise HTTPException(status_code=400, detail="Debe quedar al menos un administrador activo")

    updates = []
    values = []
    for field, column in (
        ("firstName", "first_name"),
        ("lastName", "last_name"),
        ("phone", "phone"),
        ("email", "email"),
    ):
        value = getattr(data, field)
        if value is not None:
            updates.append(f"{column} = ?")
            values.append(value)
    if data.active is not None:
        updates.append("active = ?")
        values.append(next_active)
    if data.role is not None:
        updates.append("role = ?")
        values.append(next_role)

    result = None
    if updates:
        result = connection.execute(
            f"UPDATE users SET {', '.join(updates)} WHERE id = ?",
            (*values, user_id),
        )
    if data.servicePermissions is not None:
        save_user_service_permissions(connection, user_id, data.servicePermissions)
    connection.commit()
    connection.close()
    if result is not None and result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    return {"message": "Usuario actualizado"}


@app.delete("/users/{user_id}")
def delete_user(user_id: int, user=Depends(require_admin)):
    # Elimina una cuenta después de que el administrador lo confirme.
    connection = get_database()
    if user["id"] == user_id:
        connection.close()
        raise HTTPException(status_code=400, detail="No puedes eliminar tu propia cuenta")
    target = connection.execute(
        "SELECT role FROM users WHERE id = ?",
        (user_id,),
    ).fetchone()
    if not target:
        connection.close()
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if target["role"] in ("admin", "superadmin") and user["role"] != "superadmin":
        connection.close()
        raise HTTPException(status_code=403, detail="Solo un Superadministrador puede eliminar esta cuenta")
    if target["role"] in ("admin", "superadmin"):
        other_admin = connection.execute(
            """SELECT id FROM users
            WHERE role IN ('admin', 'superadmin') AND active = TRUE AND id != ?""",
            (user_id,),
        ).fetchone()
        if not other_admin:
            connection.close()
            raise HTTPException(status_code=400, detail="Debe quedar al menos un administrador activo")
    result = connection.execute("DELETE FROM users WHERE id = ?", (user_id,))
    connection.execute(
        "DELETE FROM user_service_permissions WHERE user_id = ?",
        (user_id,),
    )
    connection.commit()
    connection.close()
    if result.rowcount == 0:
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    return {"message": "Usuario eliminado"}


@app.patch("/users/{user_id}/password")
def admin_reset_password(
    user_id: int,
    data: AdminPasswordResetRequest,
    user=Depends(require_admin),
):
    # Permite a un administrador asignar una contraseña sin enviar correo.
    connection = get_database()
    target = connection.execute(
        "SELECT role FROM users WHERE id = ?",
        (user_id,),
    ).fetchone()
    if not target:
        connection.close()
        raise HTTPException(status_code=404, detail="Usuario no encontrado")
    if target["role"] == "superadmin" and user["role"] != "superadmin":
        connection.close()
        raise HTTPException(
            status_code=403,
            detail="Solo un Superadministrador puede cambiar esta contraseña",
        )

    connection.execute(
        "UPDATE users SET password_hash = ? WHERE id = ?",
        (hash_password(data.password), user_id),
    )
    connection.execute(
        "DELETE FROM password_reset_tokens WHERE user_id = ?",
        (user_id,),
    )
    connection.commit()
    connection.close()
    return {"message": "Contraseña restablecida correctamente"}
