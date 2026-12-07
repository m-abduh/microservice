# Microservice Sederhana (Express + SQLite + Svelte + gRPC)

Microservice sederhana dengan **API Gateway + 5 service independen**, masing-masing punya database SQLite sendiri, dan frontend Svelte. Komunikasi eksternal lewat **REST** (JSON), komunikasi antar-service internal lewat **gRPC**.

## Arsitektur

```
[Frontend Svelte :5173]
        |  REST (JSON)
        v
[API Gateway :3000]  --REST--> /auth/*       -> auth-service     (:3001 REST, auth.db)
                    --REST--> /users/*      -> user-service     (:3002 REST, :50052 gRPC, users.db)
                    --REST--> /products/*   -> product-service  (:3003 REST, :50053 gRPC, products.db)
                    --REST--> /orders/*     -> order-service    (:3004 REST, orders.db)
                    --REST--> /categories/* -> category-service (:3005 REST, categories.db)

order-service --gRPC--> user-service    (GetUser)    :50052
order-service --gRPC--> product-service (GetProduct) :50053
```

| Komponen | REST | gRPC | Tanggung Jawab | DB |
|---|---:|---:|---|---|
| `api-gateway` | 3000 | - | Single entry point (reverse proxy) | - |
| `auth-service` | 3001 | - | Register/login/JWT verify | `auth.db` |
| `user-service` | 3002 | 50052 | CRUD profil user + gRPC GetUser | `users.db` |
| `product-service` | 3003 | 50053 | CRUD produk + gRPC GetProduct | `products.db` |
| `order-service` | 3004 | - | CRUD order, validasi via gRPC | `orders.db` |
| `category-service` | 3005 | - | CRUD kategori | `categories.db` |
| `frontend` (Svelte) | 5173 | - | UI | - |

## Kenapa REST + gRPC?
- **Client → Gateway: REST.** Browser/frontend paling natural pakai JSON/HTTP. Mudah debug (curl, DevTools).
- **Gateway → Service: REST.** Gateway tetap proxy HTTP sederhana; service tidak perlu tahu soal gateway.
- **Service → Service (internal): gRPC.** Kontrak kuat via `.proto` (`proto/user.proto`, `proto/product.proto`), payload biner/efisien, type-safe. Dipakai order-service saat membuat/mengubah order agar validasi user/produk pasti lewat kontrak yang jelas.

## Prasyarat
- Node.js 18+ (disarankan 20+)
- npm

## Instalasi
```bash
npm install
npm run install:all
```

## Menjalankan (Production, Docker Compose + domain)
Domain: `app.nexlab.click` (frontend) dan `api.nexlab.click` (API gateway). TLS otomatis via Caddy/Let's Encrypt.

1. Arahkan DNS A record `app.nexlab.click` dan `api.nexlab.click` ke IP server publik.
2. Buka port `80` dan `443` di firewall/security group.
3. Siapkan env:
```bash
cp .env.example .env
# edit .env: set JWT_SECRET kuat, pastikan CORS_ORIGIN/VITE_API_URL benar
```
4. Jalankan:
```bash
docker compose --profile edge up --build -d
```

Cek:
- Frontend: https://app.nexlab.click
- Gateway: https://api.nexlab.click/health

Catatan produksi:
- Hanya `caddy` (profile `edge`) yang expose `80/443`; service lain hanya di network Docker internal.
- `CORS_ORIGIN` dibatasi ke `https://app.nexlab.click`.
- `JWT_SECRET` wajib diganti nilai acak yang kuat (sama untuk semua service).

## Menjalankan di server yang sudah punya reverse proxy (mis. Coolify)
Jika port 80/443 sudah dipakai (Coolify/Traefik/Nginx), jangan jalankan Caddy. Pakai override proxy:
```bash
cp .env.example .env   # set JWT_SECRET kuat
docker compose -f docker-compose.yml -f docker-compose.proxy.yml up --build -d
```
Ini mengekspos:
- frontend: `:8082`
- api-gateway: `:3000`

Lalu di reverse proxy yang ada (Coolify), arahkan:
- `app.nexlab.click` -> `http://<IP-SERVER>:8082`
- `api.nexlab.click` -> `http://<IP-SERVER>:3000`

Pastikan DNS kedua subdomain ke IP server dan TLS di-handle proxy existing. Jangan expose 8082/3000 publik di firewall kecuali perlu.

## Menjalankan (Lokal, Docker Compose)
```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up --build
```
Frontend: http://localhost:5173  
API Gateway: http://localhost:3000

## Menjalankan (tanpa Docker)
```bash
npm install
npm run install:all
npm run dev
```

## Variabel Lingkungan (opsional)
- `JWT_SECRET` - secret JWT (default `dev-secret-change-me`, **harus sama di semua service**)
- `PORT` - port REST tiap service
- `GRPC_PORT` - port gRPC (user-service default `50052`, product-service default `50053`)
- `USER_GRPC_URL`, `PRODUCT_GRPC_URL` - alamat gRPC target untuk order-service (default `localhost:50052/50053`; di Docker: `user-service:50052`)
- `AUTH_URL`, `USER_SERVICE_URL`, `PRODUCT_SERVICE_URL`, `ORDER_SERVICE_URL`, `CATEGORY_SERVICE_URL` - URL REST target untuk gateway
- `PROTO_PATH` / `USER_PROTO_PATH` / `PRODUCT_PROTO_PATH` - override lokasi file `.proto` (opsional)

## Observability (OTel + Prometheus + Loki + Tempo + Grafana)

Stack observability jalan via Docker Compose (`docker-compose.yml`):
- **Instrumentasi**: OpenTelemetry JS (`@opentelemetry/sdk-node` + auto-instrumentation http/express/grpc) di semua 6 backend service.
- **Logs**: Pino (JSON) -> Alloy (docker log collector) -> Loki.
- **Metrics**: Prometheus scrape endpoint metrics tiap service (`:9464/metrics` internal).
- **Traces**: OTLP HTTP -> Tempo (`:4318` internal).
- **Visualisasi**: Grafana (datasource + dashboard provisioning).

Akses lokal (default bind ke localhost):
- Grafana: http://localhost:3006 (user/pass dari `.env`: `GRAFANA_ADMIN_USER` / `GRAFANA_ADMIN_PASSWORD`)
- Prometheus: http://localhost:9090
- Loki: http://localhost:3100

Catatan:
- Di mode proxy (`docker-compose.proxy.yml`) Grafana juga diexpose di host `:3006` (bisa diproxy lewat Coolify, mis. `grafana.nexlab.click`).
- Trace mencakup hop `api-gateway -> order-service -> user/product-service (gRPC)`.
- Frontend tidak di-instrument OTel (hanya log container yang dikumpulkan Alloy).

## Docker
- Root `docker-compose.yml` membangun semua service (context root) dan menjalankannya dalam satu network.
- `proto/` di-copy ke image `user/product/order-service` (`/app/proto`), jadi path proto aman di container maupun lokal.
- Build context root: `docker build -f services/order-service/Dockerfile .`

## Endpoint (via Gateway :3000, REST)

### Auth (`/auth`)
- `POST /auth/register` `{ name, email, password }`
- `POST /auth/login` `{ email, password }` -> `{ token, user }`
- `GET /auth/verify` (Bearer token)

### Users / Categories / Products / Orders
- CRUD standar di `/users`, `/categories`, `/products`, `/orders` (Bearer token). Lihat contoh di bawah.

## Contoh cepat (curl)
```bash
# register + login
curl -X POST http://localhost:3000/auth/register -H "Content-Type: application/json" \
  -d "{\"name\":\"Budi\",\"email\":\"budi@mail.com\",\"password\":\"secret\"}"
curl -X POST http://localhost:3000/auth/login -H "Content-Type: application/json" \
  -d "{\"email\":\"budi@mail.com\",\"password\":\"secret\"}"

# pakai token
curl http://localhost:3000/products -H "Authorization: Bearer <TOKEN>"
```

## Catatan
- Contoh pembelajaran: secret default, SQLite file lokal per service, gRPC insecure (tanpa TLS), tanpa service discovery.
- Untuk produksi: TLS/mTLS untuk gRPC, secret kuat, API gateway auth/rate-limit, observability, validasi & migrasi DB terkelola.
