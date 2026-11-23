# FinPulse — Real-Time Stock Trading Platform

A microservices-based stock trading platform built with **Java, Spring Boot, Apache Kafka, MySQL, Redis, WebSockets, and Python**. The system is designed to support user accounts, wallet operations, stock price updates, order processing, portfolio tracking, and event-driven notifications.

> **Project status:** This README describes the architecture and workflows covered by the project tutorial. Update service names, environment variables, API paths, and implemented features to match the exact state of your repository before publishing.

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Services](#services)
- [Technology Stack](#technology-stack)
- [Key Workflows](#key-workflows)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [API Overview](#api-overview)
- [Kafka Events](#kafka-events)
- [Engineering Notes](#engineering-notes)
- [Future Improvements](#future-improvements)

## Overview

FinPulse models the core backend workflows of an online stock trading application:

- User registration, login, and profile management
- Wallet balance management
- Stock listing and simulated live price updates
- Buy and sell order processing
- Portfolio holdings and profit/loss tracking
- Real-time market price delivery over WebSockets
- Asynchronous communication between services using Kafka
- API routing and JWT-based authentication
- A Python AI service intended for fraud/anomaly detection, such as identifying suspicious trading patterns

The platform uses independently deployable services so that user management, market data, order execution, and portfolio processing can evolve separately.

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

The diagram is a logical view. Configure the actual database schemas, Kafka topics, and service-to-service routes according to the implementation in your repository.

## Services

| Service | Responsibility | Main technologies |
|---|---|---|
| API Gateway | Central entry point, request routing, and authentication integration | Spring Cloud Gateway, JWT |
| User Service | Registration, login, profiles, and wallet balance operations | Spring Boot, Spring Data JPA, MySQL, BCrypt |
| Market Data Service | Stock data, simulated price changes, caching, and live updates | Spring Boot, Redis, WebSocket |
| Order Service | Buy/sell order APIs, order validation, wallet interaction, and event publishing | Spring Boot, MySQL, OpenFeign, Kafka |
| Portfolio Service | Holdings, average purchase price, current valuation, and P&L | Spring Boot, MySQL, Kafka |
| Notification Service | Consumes relevant events and handles notification workflows | Spring Boot, Kafka |
| AI Service | Intended fraud/anomaly analysis for suspicious trading behaviour | Python |

### User Service

- Stores user identity and account details.
- Hashes passwords using BCrypt.
- Exposes registration, login, profile, and wallet endpoints.
- Publishes a user-registration event to Kafka.

### Market Data Service

- Provides stock information and price data.
- Uses Redis to cache frequently accessed market data.
- Simulates price updates on a scheduled interval.
- Broadcasts price updates to connected clients using WebSockets.

### Order Service

- Accepts buy and sell requests.
- Validates order details and available wallet funds.
- Coordinates wallet operations with the User Service.
- Persists order records and publishes order events to Kafka.

### Portfolio Service

- Consumes buy/sell events.
- Maintains stock holdings and average purchase price.
- Calculates portfolio valuation and profit/loss using available market prices.

### Notification and AI Services

- The Notification Service consumes application events from Kafka.
- The Python AI Service is part of the high-level architecture for analysing potentially suspicious trading activity. Document specific models, features, endpoints, and evaluation results here only after they are implemented and tested.

## Technology Stack

**Backend**
- Java
- Spring Boot
- Spring Data JPA / Hibernate
- Spring Cloud Gateway
- OpenFeign
- Python

**Messaging and real-time communication**
- Apache Kafka
- WebSockets

**Storage and caching**
- MySQL
- Redis

**Security**
- JWT authentication
- BCrypt password hashing

**Development and deployment**
- Maven
- Docker
- Docker Compose
- Postman

## Key Workflows

### 1. User registration

1. Client submits registration details through the API Gateway.
2. User Service validates the request and checks whether the email is already registered.
3. Password is hashed using BCrypt.
4. User information and initial wallet balance are stored in MySQL.
5. User Service publishes a registration event to Kafka.

### 2. Live market data

1. Market Data Service retrieves or maintains stock price data.
2. Redis caches frequently accessed values.
3. A scheduled task simulates price changes.
4. Updated prices are broadcast to connected clients over WebSockets.

### 3. Buy order

1. Client submits a buy order.
2. Order Service validates the stock, quantity, and order details.
3. The required amount is calculated using the applicable price.
4. User Service is called to deduct wallet funds.
5. Order Service persists the order and publishes an order event.
6. Portfolio Service consumes the event and updates the user's holdings.

### 4. Sell order

1. Client submits a sell order.
2. Order Service validates the requested quantity against available holdings.
3. The order is processed and the wallet is credited with the sale proceeds.
4. An order event is published to Kafka.
5. Portfolio Service updates the holding quantity and related portfolio values.

> These are the intended logical flows. A production-grade trading system needs stronger guarantees around atomicity, idempotency, order state transitions, concurrency, and compensation when a downstream operation fails.

## Getting Started

### Prerequisites

Install the following tools:

- JDK version compatible with the Spring Boot version used by the services
- Maven
- Docker Desktop or Docker Engine with Docker Compose
- Git
- Postman or another API client

### 1. Clone the repository

```bash
git clone https://github.com/Tan28bha/FinPulse-AI---Powered-Stock-Trading-Platform.git
cd FinPulse-AI---Powered-Stock-Trading-Platform
```

### 2. Configure environment variables

Create a local `.env` file or configure the variables in your deployment environment. Do not commit credentials.

Example variable names (adapt these to your `application.yml` and Compose files):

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

If your repository contains a Docker Compose file for the infrastructure, start it from the directory containing that file:

```bash
docker compose up -d
```

Check container status:

```bash
docker compose ps
```

The tutorial's local infrastructure includes MySQL, Redis, and Kafka. Verify the actual service definitions and exposed ports in your Compose file.

### 4. Build the services

Run Maven from each Spring Boot service directory:

```bash
mvn clean package -DskipTests
```

Run tests before deployment when the project test suite is available:

```bash
mvn test
```

Start each service using the command appropriate to its module:

```bash
mvn spring-boot:run
```

Start the Python AI service separately using its own dependency and startup instructions, if implemented.

## Configuration

Each service should have its own configuration file, typically `src/main/resources/application.yml`.

Common configuration areas include:

- Service name and HTTP port
- MySQL JDBC URL, username, and password
- Redis host and port
- Kafka bootstrap server and consumer group
- Inter-service base URLs
- JWT signing secret and token expiry settings

Use environment variables or a secrets manager for credentials. Never store production secrets in source control.

## API Overview

The following User Service routes are described in the project implementation. Confirm the final route mappings in your controllers before using them.

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/v1/users/register` | Register a user |
| POST | `/api/v1/users/login` | Authenticate a user |
| GET | `/api/v1/users/me` | Retrieve the current user's profile |
| GET | `/api/v1/users/{userId}` | Retrieve a user by ID for service-level use |
| POST | `/api/v1/users/{userId}/funds/add?amount={amount}` | Add funds |
| POST | `/api/v1/users/{userId}/funds/deduct?amount={amount}` | Deduct funds |
| POST | `/api/v1/users/{userId}/funds/credit?amount={amount}` | Credit funds |

Add the Market Data, Order, Portfolio, and Gateway endpoints from the corresponding controllers as they are finalized.

## Kafka Events

The implementation includes event-driven communication. The User Service publishes a registration event to the `user.registered` topic.

Order and portfolio event names and payload schemas should be documented from the actual producer and consumer code. Keep event contracts versioned and consistent across services.

Example event payload shape for user registration:

```json
{
  "userId": "generated-user-id",
  "email": "trader@example.com",
  "firstName": "Alex",
  "lastName": "Morgan",
  "walletBalance": 10000.00
}
```

## Engineering Notes

Before treating this as a production trading platform, consider implementing and testing:

- Atomic order and wallet updates, ideally with a clearly defined transaction or saga strategy
- Idempotency keys to prevent duplicate order execution
- Optimistic/pessimistic locking for concurrent wallet and holding updates
- Strict JWT validation and authorization at trusted service boundaries
- Validation of positive quantities, prices, and monetary amounts
- Consistent decimal precision and currency handling
- Kafka retry, dead-letter topic, and duplicate-event handling
- Observability through structured logs, metrics, tracing, and health checks
- Automated unit, integration, and end-to-end tests
- Rate limiting and abuse protection at the gateway

The project is an educational/demo implementation unless these safeguards have been implemented and verified.

## Future Improvements

- Implement and evaluate the AI fraud/anomaly detection pipeline.
- Add limit orders, market orders, order status tracking, and cancellation.
- Add a durable event/outbox pattern for reliable event publishing.
- Add integration tests using containerized MySQL, Redis, and Kafka.
- Add CI/CD and cloud deployment automation.
- Add monitoring dashboards and distributed tracing.
- Build a frontend dashboard for live prices, order history, and portfolio analytics.

## Author

**Tanmay Bhadauria**

- GitHub: [Tan28bha](https://github.com/Tan28bha)
- Project: [FinPulse — AI-Powered Stock Trading Platform](https://github.com/Tan28bha/FinPulse-AI---Powered-Stock-Trading-Platform)
