<div align="center">

# 📈 FinPulse

### Event-Driven Stock Trading Platform built on Java, Spring Boot & Kafka

A microservices backend that models the core workflows of an online brokerage: accounts, wallets, live market prices, order execution, portfolio tracking, and asynchronous event processing.

![Java](https://img.shields.io/badge/Java-ED8B00?style=flat&logo=openjdk&logoColor=white)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-6DB33F?style=flat&logo=springboot&logoColor=white)
![Apache Kafka](https://img.shields.io/badge/Apache_Kafka-231F20?style=flat&logo=apachekafka&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?style=flat&logo=mysql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=flat&logo=redis&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat&logo=docker&logoColor=white)
![Python](https://img.shields.io/badge/Python-3776AB?style=flat&logo=python&logoColor=white)

</div>

---

## Table of Contents

- [Overview](#overview)
- [Features](#features)
- [Architecture](#architecture)
- [Services](#services)
- [Tech Stack](#tech-stack)
- [Key Workflows](#key-workflows)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [API Reference](#api-reference)
- [Kafka Events](#kafka-events)
- [Project Status](#project-status)
- [Design Considerations](#design-considerations)
- [Roadmap](#roadmap)
- [Author](#author)

---

## Overview

FinPulse is a learning-focused implementation of the backend of a stock trading application. It is split into independently deployable services so that user management, market data, order execution, and portfolio processing can evolve separately, and it uses **Kafka** for asynchronous communication between them.

**Highlights**

- Service-oriented design with an API Gateway as the single entry point
- JWT authentication with BCrypt password hashing
- Simulated live prices cached in Redis and pushed to clients over WebSockets
- Buy/sell order flow that coordinates wallet operations and publishes events
- Event-driven portfolio updates (holdings, average price, P&L)
- Dockerized local infrastructure (MySQL, Redis, Kafka)

> **Note:** FinPulse is an educational/demo project. It is not connected to real markets or real money. See [Design Considerations](#design-considerations) for what a production system would additionally require.

---

## Features

| Area | Capabilities |
|---|---|
| **Accounts** | Registration, login, profile retrieval, wallet balance management |
| **Market data** | Stock listings, scheduled simulated price updates, Redis caching, WebSocket broadcast |
| **Orders** | Buy/sell APIs, request validation, wallet funds check, order persistence |
| **Portfolio** | Holdings, average purchase price, current valuation, profit/loss |
| **Messaging** | Kafka-based events between services (user registration, orders) |
| **Security** | JWT-based auth at the gateway, BCrypt-hashed passwords |

---

## Architecture

```mermaid
flowchart TD
    Client[Web / API Client] --> Gateway[API Gateway]
    Gateway --> User[User Service]
    Gateway --> Market[Market Data Service]
    Gateway --> Order[Order Service]
    Gateway --> Portfolio[Portfolio Service]

    User --> UserDB[(MySQL)]
    Order --> OrderDB[(MySQL)]
    Portfolio --> PortfolioDB[(MySQL)]

    Market --> Redis[(Redis Cache)]
    Market --> WS[WebSocket Clients]

    User --> Kafka[(Apache Kafka)]
    Order --> Kafka
    Portfolio --> Kafka
    Kafka --> Portfolio
    Kafka --> Notify[Notification Service]
    Kafka --> AI[Python AI Service]
```

Each data-owning service has its own MySQL schema. Services interact synchronously (REST via OpenFeign) where an immediate answer is needed, and asynchronously (Kafka) where they only need to react to events.

---

## Services

| Service | Responsibility | Key technologies |
|---|---|---|
| **API Gateway** | Single entry point, routing, JWT authentication | Spring Cloud Gateway, JWT |
| **User Service** | Registration, login, profiles, wallet operations | Spring Boot, Spring Data JPA, MySQL, BCrypt |
| **Market Data Service** | Stock data, simulated price ticks, caching, live updates | Spring Boot, Redis, WebSocket |
| **Order Service** | Buy/sell APIs, validation, wallet interaction, event publishing | Spring Boot, MySQL, OpenFeign, Kafka |
| **Portfolio Service** | Holdings, average price, valuation, P&L | Spring Boot, MySQL, Kafka |
| **Notification Service** | Consumes application events and handles notifications | Spring Boot, Kafka |
| **AI Service** *(planned)* | Fraud / anomaly detection on trading behaviour | Python |

<details>
<summary><b>Service details</b></summary>

### User Service
- Stores user identity and account details
- Hashes passwords with BCrypt
- Exposes registration, login, profile, and wallet endpoints
- Publishes a registration event to Kafka

### Market Data Service
- Serves stock information and price data
- Caches frequently accessed data in Redis
- Simulates price changes on a scheduled interval
- Broadcasts updates to connected clients over WebSockets

### Order Service
- Accepts buy and sell requests
- Validates order details and available wallet funds
- Coordinates wallet operations with the User Service
- Persists orders and publishes order events to Kafka

### Portfolio Service
- Consumes buy/sell events
- Maintains holdings and average purchase price
- Computes portfolio valuation and profit/loss from available market prices

### Notification Service
- Consumes application events from Kafka and handles notification workflows

### AI Service (planned)
- Intended to analyse potentially suspicious trading activity. See [Project Status](#project-status).

</details>

---

## Tech Stack

| Layer | Technologies |
|---|---|
| **Backend** | Java, Spring Boot, Spring Data JPA / Hibernate, Spring Cloud Gateway, OpenFeign |
| **Messaging & real-time** | Apache Kafka, WebSockets |
| **Storage & caching** | MySQL, Redis |
| **Security** | JWT, BCrypt |
| **AI service** | Python |
| **Build & deploy** | Maven, Docker, Docker Compose |
| **Tooling** | Git, Postman |

---

## Key Workflows

### 1. User registration
1. Client submits registration details through the API Gateway.
2. User Service validates the request and checks that the email is not already registered.
3. The password is hashed with BCrypt.
4. User details and the initial wallet balance are stored in MySQL.
5. A registration event is published to Kafka.

### 2. Live market data
1. Market Data Service maintains stock price data.
2. Redis caches frequently accessed values.
3. A scheduled task simulates price changes.
4. Updated prices are broadcast to connected clients over WebSockets.

### 3. Buy order
1. Client submits a buy order.
2. Order Service validates the stock, quantity, and order details.
3. The required amount is calculated from the applicable price.
4. User Service is called to deduct wallet funds.
5. Order Service persists the order and publishes an order event.
6. Portfolio Service consumes the event and updates the user's holdings.

### 4. Sell order
1. Client submits a sell order.
2. Order Service validates the quantity against available holdings.
3. The order is processed and the wallet is credited with the proceeds.
4. An order event is published to Kafka.
5. Portfolio Service updates holding quantity and related values.

> These are the intended logical flows. See [Design Considerations](#design-considerations) for the guarantees a production system needs around atomicity, idempotency, and failure compensation.

---

## Getting Started

### Prerequisites

- JDK compatible with the Spring Boot version used by the services
- Maven
- Docker and Docker Compose
- Git
- Postman (or any API client)

### 1. Clone the repository

```bash
git clone https://github.com/Tan28bha/FinPulse-AI---Powered-Stock-Trading-Platform.git
cd FinPulse-AI---Powered-Stock-Trading-Platform
```

### 2. Set environment variables

Create a local `.env` file (never commit it). Adapt the names to your `application.yml` and Compose files:

```env
MYSQL_ROOT_PASSWORD=change-me
MYSQL_HOST=localhost
MYSQL_PORT=3306

REDIS_HOST=localhost
REDIS_PORT=6379

KAFKA_BOOTSTRAP_SERVERS=localhost:9092

JWT_SECRET=replace-with-a-long-random-secret
```

### 3. Start infrastructure

```bash
docker compose up -d
docker compose ps
```

This brings up MySQL, Redis, and Kafka. Check your Compose file for the exact service definitions and exposed ports.

### 4. Build and run the services

From each Spring Boot service directory:

```bash
mvn clean package -DskipTests   # build
mvn test                        # run tests, where available
mvn spring-boot:run             # start the service
```

Start the services in a sensible order: infrastructure → User, Market Data, Order, Portfolio, Notification → API Gateway.

The Python AI service is not part of the standard startup (see [Project Status](#project-status)).

---

## Configuration

Each service has its own `src/main/resources/application.yml`. Common settings:

| Setting | Purpose |
|---|---|
| Service name and HTTP port | Identity and routing |
| MySQL URL, username, password | Persistence |
| Redis host and port | Market data cache |
| Kafka bootstrap servers, consumer group | Messaging |
| Inter-service base URLs | Feign clients |
| JWT secret and token expiry | Authentication |

Use environment variables or a secrets manager for credentials. Never store production secrets in source control.

---

## API Reference

### User Service

Confirm final route mappings in the controllers before relying on them.

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/api/v1/users/register` | Register a user |
| `POST` | `/api/v1/users/login` | Authenticate a user |
| `GET` | `/api/v1/users/me` | Get the current user's profile |
| `GET` | `/api/v1/users/{userId}` | Get a user by ID (service-level use) |
| `POST` | `/api/v1/users/{userId}/funds/add?amount={amount}` | Add funds |
| `POST` | `/api/v1/users/{userId}/funds/deduct?amount={amount}` | Deduct funds |
| `POST` | `/api/v1/users/{userId}/funds/credit?amount={amount}` | Credit funds |

Market Data, Order, Portfolio, and Gateway endpoints will be added here as they are finalized.

### Example request

```bash
curl -X POST http://localhost:8080/api/v1/users/login \
  -H "Content-Type: application/json" \
  -d '{"email": "trader@example.com", "password": "your-password"}'
```

*(Adjust the host, port, and request body to match your gateway and DTOs.)*

---

## Kafka Events

| Topic | Producer | Consumers | Description |
|---|---|---|---|
| `user.registered` | User Service | Notification Service | Emitted after a user is created |

Order and portfolio topics and their payload schemas will be documented from the producer and consumer code. Event contracts should be versioned and kept consistent across services.

**`user.registered` payload**

```json
{
  "userId": "generated-user-id",
  "email": "trader@example.com",
  "firstName": "Alex",
  "lastName": "Morgan",
  "walletBalance": 10000.00
}
```

---

## Project Status

| Component | Status |
|---|---|
| User Service (auth, profile, wallet) | ✅ Implemented |
| Market Data Service (simulated prices, Redis, WebSocket) | ✅ Implemented |
| Order Service (buy/sell, wallet coordination) | ✅ Implemented |
| Portfolio Service (holdings, P&L) | ✅ Implemented |
| API Gateway with JWT | ✅ Implemented |
| Kafka event flow | ✅ Implemented (`user.registered` documented) |
| Notification Service | 🟡 Consumes events; workflows basic |
| Python AI fraud/anomaly service | 🔲 Planned, with no models or results to report yet |

---

## Design Considerations

FinPulse demonstrates the architecture; a production trading system would additionally need:

- **Atomicity:** a defined transaction or saga strategy for order + wallet updates
- **Idempotency:** idempotency keys to prevent duplicate order execution
- **Concurrency:** optimistic/pessimistic locking on wallet and holding updates
- **Security:** strict JWT validation and authorization at trusted service boundaries
- **Validation:** positive quantities, prices, and amounts; consistent decimal precision
- **Resilience:** Kafka retries, dead-letter topics, and duplicate-event handling
- **Observability:** structured logs, metrics, tracing, and health checks
- **Testing:** unit, integration, and end-to-end tests
- **Protection:** rate limiting and abuse prevention at the gateway

---

## Roadmap

- [ ] Implement and evaluate the AI fraud/anomaly detection pipeline
- [ ] Market and limit orders, order status tracking, and cancellation
- [ ] Transactional outbox pattern for reliable event publishing
- [ ] Integration tests with containerized MySQL, Redis, and Kafka (Testcontainers)
- [ ] CI/CD pipeline and cloud deployment
- [ ] Monitoring dashboards and distributed tracing
- [ ] Frontend dashboard for live prices, order history, and portfolio analytics

---

## Author

**Tanmay Bhadauria**

- GitHub: [@Tan28bha](https://github.com/Tan28bha)
- Project: [FinPulse](https://github.com/Tan28bha/FinPulse-AI---Powered-Stock-Trading-Platform)
