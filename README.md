# Microservice Sederhana (Express + SQLite + Svelte)

Microservice sederhana dengan **API Gateway + 5 service independen**, masing-masing punya database SQLite sendiri, dan frontend Svelte.

## Arsitektur

```
[Frontend Svelte :5173]
        |
        v
[API Gateway :3000]  ---> /auth/*       -> auth-service     (:3001, auth.db)
                    ---> /users/*      -> user-service     (:3002, users.db)
                    ---> /products/*   -> product-service  (:3003, products.db)
                    ---> /orders/*     -> order-service    (:3004, orders.db)
                    ---> /categories/* -> category-service (:3005, categories.db)

order-service --(HTTP internal)--> user-service, product-service (validasi data)
```

| Komponen | Port | Tanggung Jawab | DB |
|---|---:|---|---|
| `api-gateway` | 3000 | Reverse proxy / single entry point | - |
| `auth-service` | 3001 | Registrasi, login, verifikasi JWT | `auth.db` |
| `user-service` | 3002 | CRUD profil user | `users.db` |
| `product-service` | 3003 | CRUD produk | `products.db` |
| `order-service` | 3004 | CRUD order (validasi user & produk) | `orders.db` |
| `category-service` | 3005 | CRUD kategori | `categories.db` |
| `frontend` (Svelte) | 5173 | UI sederhana untuk semua service | - |

Semua endpoint CRUD (kecuali register/login) dilindungi JWT Bearer token dari `auth-service`. Frontend mengakses semua service lewat gateway (`:3000`).

## Prasyarat
- Node.js 18+ (disarankan 20+)
- npm

## Instalasi
```bash
npm install
npm run install:all
```

## Menjalankan
```bash
npm run dev
```
Menjalankan gateway + 5 service + frontend sekaligus (concurrently).

Frontend: http://localhost:5173  
API Gateway: http://localhost:3000

## Variabel Lingkungan (opsional)
- `JWT_SECRET` - secret JWT (default `dev-secret-change-me`, **harus sama di semua service**)
- `PORT` - port tiap service
- `AUTH_URL`, `USER_SERVICE_URL`, `PRODUCT_SERVICE_URL`, `ORDER_SERVICE_URL`, `CATEGORY_SERVICE_URL` - URL target (dipakai gateway & order-service)

## Endpoint (via Gateway :3000)

### Auth (`/auth`)
- `POST /auth/register` `{ name, email, password }`
- `POST /auth/login` `{ email, password }` -> `{ token, user }`
- `GET /auth/verify` (Bearer token)
- `GET /auth/health`

### Users (`/users`, Bearer token)
- `GET /users` / `GET /users/:id`
- `POST /users` `{ name, email, phone?, address? }`
- `PUT /users/:id` / `DELETE /users/:id`

### Categories (`/categories`, Bearer token)
- `GET /categories` / `GET /categories/:id`
- `POST /categories` `{ name, description? }`
- `PUT /categories/:id` / `DELETE /categories/:id`

### Products (`/products`, Bearer token)
- `GET /products` / `GET /products/:id`
- `POST /products` `{ name, price, stock?, categoryId?, description? }`
- `PUT /products/:id` / `DELETE /products/:id`

### Orders (`/orders`, Bearer token)
- `GET /orders` / `GET /orders/:id`
- `POST /orders` `{ userId, productId, quantity }` (validasi user & produk, hitung total)
- `PUT /orders/:id` `{ status?, quantity? }`
- `DELETE /orders/:id`

## Contoh cepat (curl)
```bash
# register
curl -X POST http://localhost:3000/auth/register -H "Content-Type: application/json" \
  -d "{\"name\":\"Budi\",\"email\":\"budi@mail.com\",\"password\":\"secret\"}"

# login
curl -X POST http://localhost:3000/auth/login -H "Content-Type: application/json" \
  -d "{\"email\":\"budi@mail.com\",\"password\":\"secret\"}"

# pakai token
curl http://localhost:3000/products -H "Authorization: Bearer <TOKEN>"
```

## Catatan
- Contoh pembelajaran: secret default, SQLite file lokal per service, tanpa service discovery.
- Untuk produksi: secret kuat, HTTPS, service discovery, observability, validasi & migrasi DB terkelola.
