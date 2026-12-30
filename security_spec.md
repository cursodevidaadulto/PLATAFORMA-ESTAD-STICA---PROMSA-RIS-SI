# Especificación de Seguridad Firestore – PROMSA RIS SI

## 1. Invariantes de Datos

1. **Exclusividad territorial San Ignacio**: Ningún documento en `territories`, `promsa_records` o `budget_records` puede crearse o actualizarse con `provincia != "SAN IGNACIO"`.
2. **Aislamiento de privilegios (RBAC)**: Solo un administrador verificado (presente en `/admins/{uid}` o el correo administrador inicial `cursodevidaadulto@gmail.com` con `email_verified == true`) puede escribir datos estadísticos, lotes de importación, auditorías de calidad, logs de sincronización, catálogo territorial, fuentes de datos o roles.
3. **Aislamiento de PII**: El perfil en `/users/{userId}` (que contiene `email`) solo puede ser leído por el propietario (`request.auth.uid == userId`) o un administrador. Un usuario estándar nunca puede autoasignarse `role: "admin"` ni modificar su rol.
4. **Integridad de validación**: Toda creación y actualización ejecuta `isValid[Entity](incoming())`, verifica longitud y tipo en cada campo y utiliza `request.time` para marcas de tiempo.
5. **Trazabilidad inmutable**: Las observaciones de calidad resueltas conservan `valorOriginal`, `campo`, `auditId` y `createdBy` sin modificar los registros estadísticos originales.

## 2. Payloads de Prueba ("Dirty Dozen")

1. Registro `promsa_records` con `provincia: "JAEN"` -> DENEGADO.
2. Registro `budget_records` con `provincia: "CAJAMARCA"` -> DENEGADO.
3. Usuario con `role: "consulta"` intentando crear `promsa_records` -> DENEGADO.
4. Usuario creando su propio `/users/{uid}` con `role: "admin"` -> DENEGADO.
5. Usuario actualizando su propio `/users/{uid}` cambiando `role` a `"admin"` -> DENEGADO.
6. Usuario no administrador leyendo `/users/{otroUid}` -> DENEGADO.
7. Correo administrador con `email_verified: false` escribiendo en `data_sources` -> DENEGADO.
8. Documento `promsa_records` con campo fantasma `isAdmin: true` -> DENEGADO.
9. Documento `promsa_records` con ID de más de 128 caracteres o caracteres inválidos -> DENEGADO.
10. Actualización de `quality_observations` cambiando `valorOriginal` o `createdBy` -> DENEGADO.
11. Creación de `territories` con `categoria: "INVALID"` -> DENEGADO.
12. Creación de `sync_logs` por usuario sin `email_verified: true` -> DENEGADO.
