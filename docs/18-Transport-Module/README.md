# Volume 18: Transport Module

## 18.1 Overview

The Transport module manages vehicles, drivers, routes, stops, trips, student allocations, and fuel logs.

## 18.2 Core Models

### Vehicle
| Field | Type | Description |
|-------|------|-------------|
| vehicle_no | CharField(20) | Registration number (unique) |
| model | CharField(50) | Vehicle model |
| capacity | IntegerField | Seating capacity |
| vehicle_type | CharField(20) | Bus/Van/MiniBus/Car/Other |
| color | CharField(30) | Color |
| engine_no | CharField(50) | Engine number |
| chassis_no | CharField(50) | Chassis number |
| insurance_expiry | DateField | Insurance expiry |
| fitness_expiry | DateField | Fitness expiry |
| tax_token_expiry | DateField | Tax token expiry |

### Driver
| Field | Type | Description |
|-------|------|-------------|
| name | CharField(200) | Driver name |
| license_no | CharField(50) | License number (unique) |
| phone | CharField(20) | Phone |
| license_expiry | DateField | License expiry |
| joining_date | DateField | Joining date |
| salary | DecimalField(10,2) | Salary |

### Route
| Field | Type | Description |
|-------|------|-------------|
| name | CharField(200) | Route name |
| start_point | CharField(200) | Start point |
| end_point | CharField(200) | End point |
| distance_km | DecimalField(6,2) | Distance |
| fare_amount | DecimalField(10,2) | Fare |
| duration_minutes | IntegerField | Duration |

### Stop
| Field | Type | Description |
|-------|------|-------------|
| name | CharField(200) | Stop name |
| route | FK → Route | Route |
| order | IntegerField | Order |
| arrival_time | TimeField | Arrival time |
| fare_from_start | DecimalField(10,2) | Fare from start |

### Trip
| Field | Type | Description |
|-------|------|-------------|
| route | FK → Route | Route |
| vehicle | FK → Vehicle | Vehicle |
| driver | FK → Driver | Driver |
| trip_date | DateField | Trip date |
| departure_time | TimeField | Departure |
| arrival_time | TimeField | Arrival |
| status | CharField(10) | Scheduled/InProgress/Completed/Cancelled |

### TransportAllocation
| Field | Type | Description |
|-------|------|-------------|
| student | FK → Student | Student |
| route | FK → Route | Route |
| stop | FK → Stop | Stop |
| vehicle | FK → Vehicle | Vehicle |
| academic_year | FK → AcademicYear | Academic year |
| is_active | BooleanField | Active |

### FuelLog
| Field | Type | Description |
|-------|------|-------------|
| vehicle | FK → Vehicle | Vehicle |
| date | DateField | Date |
| quantity_liters | DecimalField(6,2) | Quantity |
| rate_per_liter | DecimalField(6,2) | Rate |
| total_amount | DecimalField(10,2) | Total |
| fuel_type | CharField(10) | Diesel/Petrol/CNG/Electric |
| station | CharField(200) | Station |

## 18.3 API Endpoints

| Endpoint | Description |
|----------|-------------|
| `/api/transport/vehicles/` | CRUD vehicles |
| `/api/transport/drivers/` | CRUD drivers |
| `/api/transport/routes/` | CRUD routes |
| `/api/transport/stops/` | CRUD stops |
| `/api/transport/trips/` | CRUD trips |
| `/api/transport/transport-allocations/` | Student allocations (must pass `?academic_year=<id>` to read a non-current session) |
| `/api/transport/fuel-logs/` | CRUD fuel logs |
