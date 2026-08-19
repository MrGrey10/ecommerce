# Art Mento — E-commerce Design Spec

> **SUPERSEDED IN PART (2026-08-19).** Project pivoted from 3D-printed models to jewelry.
> The product model is replaced by `docs/catalog-data-model.md`; section 9 (AWS ECS Fargate)
> is replaced by `docs/deployment-platform.md` (single Hetzner VPS + Docker Compose).
> Payments, shipping, auth, and i18n sections remain valid. See `docs/README.md`.

**Date:** 2026-04-10
**Project:** Art Mento (назва тимчасова)
**Description:** Сайт для продажу 3D друкованих та розфарбованих моделей героїв коміксів, фільмів, книг. Підтримка української та англійської мов, оплата в Україні та закордон.

---

## 1. Загальна архітектура

Два окремих джерела даних:
- **Власна CMS** — контекст `content` у NestJS API: увесь контент каталогу (моделі, фото, описи). Редагується через `/admin` у Next.js.
- **NestJS API + PostgreSQL** — бізнес-логіка: користувачі, кошик, замовлення, оплати, доставка.

```
Клієнт (браузер)
    ↓
CloudFront (CDN + SSL)
    ↓
Next.js 14 (ECS Fargate)
    └── NestJS API (ECS Fargate)    → контент каталогу + бізнес-логіка
            ├── PostgreSQL (RDS)
            ├── Redis (ElastiCache)
            └── AWS S3 (медіафайли)
```

---

## 2. Стек технологій

| Шар | Технологія |
|-----|-----------|
| Frontend | Next.js 14 (App Router, SSR + SSG/ISR) |
| CMS | власна: контекст `content` у API, редактор `/admin` у Next.js |
| Backend API | NestJS (TypeScript) |
| База даних | PostgreSQL (AWS RDS) |
| Кеш / Сесії | Redis (AWS ElastiCache) |
| State (фронт) | Zustand |
| Auth | NextAuth.js (Magic Link, Google OAuth) |
| i18n | next-intl (uk / en) |
| Платежі | Stripe + LiqPay + NOWPayments + Післяплата |
| Доставка UA | Нова Пошта API + Укрпошта API |
| Доставка INT | EasyPost (DHL, FedEx, UPS) |
| Медіа | AWS S3 + CloudFront |
| Деплой | AWS ECS Fargate (Docker) |
| CI/CD | GitHub Actions |
| Моніторинг | CloudWatch + Sentry |
| Email | AWS SES |

---

## 3. Каталог та власна CMS

### Структура товару

```typescript
Product {
  _id: string
  slug: string
  name: { uk: string; en: string }
  description: { uk: text; en: text }
  price: number                          // USD
  images: Image[]                        // файли в об'єктному сховищі, метадані в content.mediaAsset
  inStock: boolean
  stockCount: number

  // Характеристики друку
  scale: string                          // 1:6, 1:12, 75mm...
  height: number                         // мм
  weight: number                         // грам (для розрахунку доставки)
  dimensions: { length, width, height }  // см (для розрахунку доставки)
  material: 'PLA' | 'PETG' | 'Resin'
  paintingStyle: 'standard' | 'premium' | 'diorama'

  // SEO
  seo: { title: string; description: string; ogImage: Image }

  relatedProducts: ProductRef[]
}
```

### Рендеринг каталогу

- **SSG + ISR**: популярні сторінки товарів пре-рендеряться при білді
- При публікації контенту → outbox-воркер API кличе `/api/revalidate` → Next.js ревалідує теги `catalog` і `product:{slug}`
- Нові товари підхоплюються через ISR без повного ребілду

### Каталог на фронті

- Фільтрація: діапазон ціни
- Сортування: новинки, популярні, ціна (зрост/спад)
- Пагінація: курсорна (продуктивна при тисячах товарів)
- Пошук: SQL-запити контексту `content` (`ILIKE` + trigram-індекс)

### Редактор контенту

Частина Next.js проєкту на `/admin`: список товарів, форма з табами `uk|en`, сітка варіантів, медіатека, чернетки та публікація.

---

## 4. Кошик та замовлення

### Кошик

- Зберігається в **Redis** (TTL 7 днів)
- Неавторизовані: кошик прив'язаний до `sessionId` (cookie)
- При авторизації: кошик мерджиться з акаунтом
- Стан на фронті: **Zustand**

### Процес оформлення замовлення

```
1. Кошик
2. Дані доставки (ім'я, телефон, адреса; email — опціональний)
3. Вибір кур'єра + автоматичний розрахунок вартості
4. Вибір способу оплати
5. Підтвердження
6. Оплата
7. Сторінка успіху з номером замовлення
```

### Гостові замовлення

- Без реєстрації та без email
- Ідентифікація: `orderNumber` (AM-2026-0001) + телефон
- Email опціональний — для отримання підтвердження

### Структура замовлення (PostgreSQL)

```typescript
Order {
  id: uuid
  orderNumber: string                    // AM-2026-0001
  userId?: uuid                          // null для гостей
  guestPhone?: string

  status: 'pending' | 'paid' | 'in_production' | 'shipped' | 'delivered' | 'cancelled'

  items: OrderItem[]                     // snapshot ціни на момент замовлення

  shippingAddress: {
    country: string
    region: string
    city: string
    street: string
    building: string
    apartment?: string
    postalCode: string
    phone: string
  }

  shippingMethod: {
    carrier: 'nova_poshta' | 'ukrposhta' | 'dhl' | 'fedex' | 'ups'
    serviceType: string
    cost: number
    estimatedDays: number
    trackingNumber?: string
  }

  payment: {
    method: 'stripe' | 'liqpay' | 'crypto' | 'cash_on_delivery'
    status: 'pending' | 'paid' | 'failed' | 'refunded'
    transactionId?: string
    paidAt?: timestamp
  }

  subtotal: number
  shippingCost: number
  total: number
  currency: 'USD' | 'UAH'

  createdAt: timestamp
  updatedAt: timestamp
}
```

---

## 5. Платежі

### Stripe (міжнародні картки)
- Stripe Elements (власна форма) або Stripe Checkout
- Підтримує Visa/Mastercard, Apple Pay, Google Pay
- Webhook: `POST /webhooks/stripe` — підтверджує оплату асинхронно
- Валюта: USD

### LiqPay (Україна)
- Картки українських банків, Приват24
- Редирект-модель → повернення на `/order/success`
- Webhook для підтвердження
- Валюта: UAH (конвертація за курсом НБУ, кешується в Redis на 1 годину)

### Крипто — NOWPayments
- BTC, ETH, USDT та 300+ монет
- Webhook для підтвердження транзакції
- Базова валюта розрахунків: USDT

### Післяплата (cash_on_delivery)
- Тільки для доставки по Україні
- Замовлення → статус `in_production` без очікування транзакції
- Опціонально: SMS підтвердження (Twilio або lifecell API)

### Безпека вебхуків
- Stripe: верифікація підпису `stripe.webhooks.constructEvent`
- LiqPay: верифікація SHA1 підпису
- NOWPayments: верифікація HMAC підпису
- Всі вебхуки ідемпотентні — повторний виклик не дублює оплату

### Структура NestJS

```
PaymentsModule
  ├── PaymentsService        // спільна логіка, статуси
  ├── StripeService
  ├── LiqPayService
  ├── CryptoService          // NOWPayments
  └── WebhooksController     // /webhooks/stripe, /webhooks/liqpay, /webhooks/crypto
```

---

## 6. Доставка

### Логіка вибору

```
Країна = Україна
  → Нова Пошта (відділення / поштомат / кур'єр)
  → Укрпошта (відділення / адресна)
  → Доступна: Післяплата

Країна = інша
  → DHL, FedEx, UPS (через EasyPost)
  → Тільки передоплата (Stripe, крипто)
```

### Нова Пошта API v2
- Розрахунок вартості: `getDocumentPrice`
- Пошук відділень/поштоматів за містом
- Трекінг: `getStatusDocuments`

### Укрпошта REST API
- Адресна доставка та відділення
- Розрахунок вартості + трекінг

### EasyPost (міжнародні)
- Агрегатор: один API для DHL, FedEx, UPS, USPS та 100+ кур'єрів
- Порівняння тарифів в реальному часі
- Генерація shipping label
- Уніфікований трекінг

### Вага та габарити
- Зберігаються в контенті (поля `weight`, `dimensions`)
- Для замовлень з кількома товарами: сумарна вага + алгоритм пакування для габаритів

### Структура NestJS

```
ShippingModule
  ├── ShippingService        // спільна логіка, вибір провайдера
  ├── NovaPoshtaService
  ├── UkrposhtaService
  └── EasyPostService
```

---

## 7. Авторизація та користувачі

### NextAuth.js провайдери
- Magic Link (email, без пароля)
- Google OAuth

### Структура користувача (PostgreSQL)

```typescript
User {
  id: uuid
  email?: string
  name?: string
  phone?: string
  role: 'customer' | 'admin'
  preferredLanguage: 'uk' | 'en'
  preferredCurrency: 'USD' | 'UAH'
  addresses: Address[]
  createdAt: timestamp
}
```

### Гостові замовлення
- Без реєстрації та без email
- При реєстрації з тим самим телефоном → замовлення автоматично прив'язуються до акаунту

### Адмін-панель (`/admin`)
- Управління замовленнями та статусами
- Перегляд статистики
- Тільки для `role: admin`
- Контент каталогу — там же, у `/admin`

---

## 8. Інтернаціоналізація (i18n)

**Бібліотека:** `next-intl`

### URL структура
```
/uk/...   → українська
/en/...   → англійська
/         → редирект (за Accept-Language або cookie NEXT_LOCALE)
```

### Що перекладається
- UI (кнопки, навігація, помилки, повідомлення)
- Контент товарів із власної CMS (`name.uk` / `name.en`, `description.uk` / `description.en`)
- Email-повідомлення (підтвердження замовлення)
- SEO метадані

### Що не перекладається
- Ціни — завжди USD (UAH показується поряд як довідкова)
- `/admin` — тільки англійська

### Файли
```
/messages
  ├── uk.json
  └── en.json
```

---

## 9. Інфраструктура та деплой

### AWS сервіси

| Сервіс | Призначення |
|--------|-------------|
| Route 53 | DNS |
| CloudFront | CDN + SSL термінація |
| ECS Fargate | Next.js + NestJS контейнери |
| RDS (PostgreSQL) | Основна БД |
| ElastiCache (Redis) | Кеш, сесії, кошики |
| S3 | Медіафайли |
| ECR | Docker образи |
| ACM | SSL сертифікати |
| SES | Відправка email |
| Secrets Manager | API ключі, паролі |
| CloudWatch | Логи та метрики |

### Контейнеризація
- Next.js → Docker → ECR → ECS Fargate
- NestJS → Docker → ECR → ECS Fargate
- `docker-compose.yml` для локальної розробки

### CI/CD (GitHub Actions)
```
push → тести (Jest, E2E) → білд Docker образів → push ECR → деплой ECS (rolling update)
```

### Середовища
```
main branch     → production  (artmento.com)
develop branch  → staging     (staging.artmento.com)
```

### Масштабування
- ECS Auto Scaling за CPU/Memory
- RDS Read Replica при зростанні навантаження на читання
- CloudFront кешує статику та SSG сторінки

### Моніторинг
- CloudWatch — логи та метрики
- Sentry — відстеження помилок (фронт + бек)
