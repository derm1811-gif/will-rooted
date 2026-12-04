# Wild & Rooted

Aplicación web sobre naturaleza y biodiversidad, con páginas informativas, registro e inicio de sesión de usuarios y un panel de administración. El Frontend usa React y Vite; la API está implementada con FastAPI y puede guardar cuentas en PostgreSQL (Neon) o SQLite local.

## Documentación

- [Manual básico de la web](docs/Manual_Web_Wild_and_Rooted.docx)
- [Guía de estudio: herramientas y ejemplos](docs/Guia_Estudio_Herramientas_Wild_and_Rooted.docx)

## Tecnologías

- React, React Router y Vite.
- Tailwind CSS para estilos y componentes.
- FastAPI, Pydantic y Uvicorn para la API.
- PostgreSQL en Neon o SQLite local para los usuarios.

## Estructura del proyecto

- `Frontend/`: aplicación React, configuración de Vite y Tailwind, y dependencias npm.
- `Backend/`: API FastAPI, configuración Python y base de datos local.
- `docs/`: documentación de la aplicación.

## Requisitos

- Node.js y npm.
- Python 3.
- Una base de datos Neon si se desea trabajar con PostgreSQL. SQLite local se usa cuando `DATABASE_URL` está vacía.

## Configuración y ejecución local

1. Instala las dependencias del Frontend:

   ```powershell
   npm --prefix Frontend install
   ```

2. Instala las dependencias del Backend:

   ```powershell
   pip install -r Backend\requirements.txt
   ```

3. Crea `Backend\.env` y define `APP_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` y `DATABASE_URL`. La contraseña de administrador debe tener al menos 10 caracteres. Para la recuperación de contraseña configura `RESEND_API_KEY`, `RESEND_FROM_EMAIL` y `FRONTEND_URL`. `RESEND_FROM_EMAIL` debe ser una dirección o nombre de remitente autorizado en tu cuenta de Resend. La API envía el enlace directamente al correo asociado a la cuenta; este envío no depende de `ADMIN_EMAIL` ni de la configuración SMTP. No incluyas el archivo `.env` en Git ni compartas sus valores.

   Para enviar mensajes del formulario de contacto, configura también `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL` y `SMTP_SECURITY`. Con Gmail, crea una contraseña de aplicación de 16 caracteres con la verificación en dos pasos; no uses la contraseña de la cuenta ni la del administrador. `CONTACT_EMAIL` es opcional: si no se define, los mensajes de contacto llegan a `ADMIN_EMAIL`. Usa `SMTP_SECURITY=starttls` normalmente; para un servidor con TLS implícito usa `ssl`.

   - Para probar recuperación local sin enviar correo, configura `APP_ENV=development` y `PASSWORD_RESET_DELIVERY=console`. El enlace de recuperación se escribe en la terminal del Backend y solo se permite con `FRONTEND_URL` apuntando a `localhost` o `127.0.0.1`. No uses este modo en producción.

   - Para Neon, usa la cadena exacta de **Connect** y asegúrate de que tenga una sola vez el prefijo `postgresql://` (o `postgres://`) y que incluya `sslmode=require`.
   - Para usar SQLite local sin borrar una `DATABASE_URL` guardada, establece `USE_LOCAL_SQLITE=true`. Esta opción ignora la URL solo para la conexión de la aplicación.
   - Para usar la base remota, establece `USE_LOCAL_SQLITE=false` y configura `DATABASE_URL`.
   - Si SMTP no está disponible, el formulario de `/contacto` abre el cliente de correo local con `VITE_CONTACT_EMAIL` de `Frontend\.env`; el usuario debe confirmar el envío allí. La recuperación de contraseña usa Resend desde la API.

4. Inicia el Backend en una terminal:

   ```powershell
   python -m uvicorn Backend.main:app --reload
   ```

5. Inicia el Frontend en otra terminal:

   ```powershell
   npm --prefix Frontend run dev
   ```

6. Abre la dirección local indicada por Vite, normalmente `http://localhost:5173`. La documentación interactiva de la API está en `http://127.0.0.1:8000/docs`.

El Backend crea la tabla de usuarios y, si están configurados `ADMIN_EMAIL` y `ADMIN_PASSWORD`, crea o actualiza la cuenta administradora al arrancar. La tabla se crea en la base seleccionada por `DATABASE_URL`. Cambiar de SQLite a Neon no copia automáticamente los usuarios existentes.

## Páginas y administración

- `/`: portada y carrusel de imágenes.
- `/servicios`: experiencias de viaje de ejemplo por destinos naturales.
- `/nosotros`: misión y visión.
- `/contacto`: información de contacto y formulario de envío por SMTP, con alternativa al cliente de correo local si SMTP no está configurado.
- `/login`: inicio de sesión y formulario emergente de registro.
- `/perfil`: resumen de la cuenta y confirmación de sesión para usuarios autenticados.
- `/recuperar`: solicitud de recuperación de contraseña por correo; requiere Resend configurado en la API.
- `/restablecer`: formulario protegido por enlace de un solo uso, válido durante 30 minutos.
- `/admin`: panel protegido para buscar, filtrar, activar, desactivar y eliminar cuentas.

Las sesiones expiran después de 30 minutos por defecto o de 24 horas si se selecciona “Recordarme”. Cambiar la contraseña invalida las sesiones existentes.

El panel requiere una sesión de administrador. La API impide desactivar o eliminar la propia cuenta y evita dejar el sistema sin un administrador activo.

### Fuentes de las imágenes de servicios

Las imágenes de las experiencias se descargaron de Pixabay y se guardan localmente en `Frontend/src/assets/images/`.

- Amazonas — [sasint, Pixabay](https://pixabay.com/es/photos/selva-ruta-pasos-manera-luz-de-sol-1807476/).
- Valle de Cocora — [javallma, Pixabay](https://pixabay.com/es/photos/valle-de-cocora-panorama-colombia-2912475/).
- Caribe — [minnick36, Pixabay](https://pixabay.com/es/photos/caribe-playa-agua-azul-oceano-2357829/).
- Fauna de los Llanos — [Alexas_Fotos, Pixabay](https://pixabay.com/es/photos/carpinchos-capibara-fauna-silvestre-3557854/).
- Flores de Jardín — [schauhi, Pixabay](https://pixabay.com/es/photos/prado-de-flores-flor-prado-jard%C3%ADn-4786409/).
- Río colombiano — [Makalu, Pixabay](https://pixabay.com/es/photos/colombia-rio-mendiguaca-flujo-agua-4931473/).

## Comandos útiles

```powershell
npm --prefix Frontend run build
npm --prefix Frontend run lint
```

`.gitignore` excluye dependencias, compilaciones, entornos locales, secretos y el archivo SQLite local.
