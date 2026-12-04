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

from dotenv import load_dotenv
from fastapi import BackgroundTasks, Depends, FastAPI, HTTPException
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
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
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

    @field_validator("destination", "category", "title", "description", "duration", "price")
    @classmethod
    def normalize_service_text(cls, value):
        value = " ".join(value.split())
        if not value:
            raise ValueError("El campo no puede estar vacío")
        return value

    @field_validator("imageUrl")
    @classmethod
    def validate_image_url(cls, value):
        if value is not None and not re.fullmatch(
            r"/uploads/services/[a-f0-9]{32}\.(?:jpg|png|webp)",
            value,
        ):
            raise ValueError("La imagen seleccionada no es válida")
        return value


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
            "imageIndex": row["image_index"],
            "imageUrl": row["image_url"],
        }
        for row in rows
    ]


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
