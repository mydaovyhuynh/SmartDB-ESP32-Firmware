# SmartDB – IoT Electrical Safety Monitoring System

## 1. Project Overview

SmartDB is an IoT-based Electrical Safety Monitoring System designed to monitor electrical conditions and detect potential hazards in electrical distribution boxes.

The system integrates hardware sensors, a backend server, Firebase, and a React Native mobile application to provide real-time electrical monitoring, abnormal condition detection, and safety alerts.

By continuously collecting and analyzing electrical data, SmartDB aims to help users identify potential electrical risks before they develop into serious hazards.

## 2. Key Features

- **Real-Time Monitoring:** Displays electrical measurements, including current, voltage, and temperature.
- **Temperature Monitoring:** Tracks temperature changes to identify abnormal heating conditions.
- **Electrical Safety Alerts:** Notifies users when monitored values exceed configured safety thresholds.
- **Thermal Anomaly Detection:** Designed to identify abnormal heat concentrations using thermal imaging and AI analysis.
- **Historical Data:** Stores monitoring readings in Firebase for historical tracking.
- **Automatic Data Synchronization:** Synchronizes monitoring information between the backend, Firebase, and the mobile application.
- **Automated Protection:** Designed to support automatic circuit breaker control when dangerous electrical conditions are detected.

## 3. System Architecture

SmartDB consists of three main components:

### Hardware Layer
- ESP32 microcontroller
- SCT-013-000 current sensor
- MLX90640 thermal camera
- Electrical monitoring components

The hardware layer collects electrical measurements and thermal data from the electrical distribution box and sends the readings to the backend server.

### Backend Layer
- Node.js
- Express.js
- TypeScript
- Firebase / Cloud Firestore
- Roboflow AI integration

The backend receives sensor data through REST API endpoints, processes incoming readings, evaluates safety thresholds, generates alerts, and stores monitoring data in Firebase.

### Mobile Application Layer
- React Native
- Expo
- TypeScript

The mobile application communicates with the backend to retrieve monitoring information and display electrical conditions, alerts, and historical readings.

## 4. Technology Stack

| Component | Technologies |
|---|---|
| Microcontroller | ESP32 |
| Current Sensor | SCT-013-000 |
| Thermal Camera | MLX90640 |
| Mobile App | React Native, Expo |
| Programming Language | TypeScript, JavaScript |
| Backend | Node.js, Express.js |
| Database | Firebase Firestore |
| AI Integration | Roboflow |
| Version Control | Git, GitHub |

## 5. Project Structure

The project is organized into separate hardware, backend, and frontend components.

```text
SmartDB/
│
├── smartdb_frontend/
│   ├── assets/
│   ├── src/
│   ├── components/
│   ├── screens/
│   └── package.json
│
├── smartdb-backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middlewares/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── app.ts
│   │   └── server.ts
│   ├── package.json
│   └── .env
│
└── SmartDB-ESP32-Firmware/
    └── ESP32 firmware files
```

*Note: The folder structure may vary depending on the latest project implementation.*

## 6. How the System Works

The SmartDB monitoring process follows these steps:

1. The ESP32 collects electrical measurements from connected sensors.
2. The ESP32 sends sensor readings to the backend through an HTTP POST request.
3. The backend validates and processes the incoming data.
4. The backend evaluates readings against configured safety thresholds.
5. Monitoring data and generated alerts are stored in Firebase Firestore.
6. The React Native application retrieves updated information from the backend.
7. Users can monitor electrical conditions and receive safety alerts through the mobile application.

## 7. Installation and Setup

### Prerequisites

Make sure the following tools are installed:

- Node.js and npm
- Git
- Expo Go or an Android/iOS development environment
- Firebase project
- Arduino IDE (for ESP32 firmware development)

### A. Clone the Repository

Since I'm using the monofolder structure. Frontend and backend is in the same parent folder.
Clone the frontend and backend repositories:

```bash
git clone https://github.com/lynyheang2016-hue/SmartDB-Mobile-Application

```

Clone the ESP32 firmware repository if available:

```bash
git clone <FIRMWARE_REPOSITORY_URL>
```

### B. Set Up the Backend

Navigate to the backend directory:

```bash
cd smartdb-backend
```

Install dependencies:

```bash
npm install
```

Configure your environment variables in `.env`.

Example configuration (adjust variable names to match the actual backend implementation):

```env
PORT=3000
FIREBASE_PROJECT_ID=
DEVICE_API_KEY=
ROBOFLOW_API_KEY=
```

Start the backend server using the available npm script:

```bash
npm run dev
```

### C. Set Up the Mobile Application

Navigate to the frontend directory:

```bash
cd smartdb_frontend
```

Install dependencies:

```bash
npm install
```

Configure the backend API URL and application key in the frontend configuration file.

For example:

```typescript
export const API_URL = "YOUR_BACKEND_URL";
export const APP_KEY = "YOUR_APP_KEY";
```

Start the Expo development server:

```bash
npx expo start
```

Scan the QR code using Expo Go or run the application in your configured simulator.

### D. Set Up Firebase

1. Create or open your Firebase project.
2. Enable Cloud Firestore.
3. Configure Firebase credentials for the backend.
4. Ensure the backend has the appropriate database permissions.
5. Verify that incoming monitoring readings are stored correctly.

**Important:** Never commit `.env` files, Firebase service account credentials, or API keys to GitHub.

## 8. API Integration

The backend exposes REST API endpoints for communication between the hardware, server, and mobile application.

The main sensor ingestion endpoint is:

```http
POST /api/ingest
```

The endpoint receives incoming sensor measurements from the ESP32.

Example sensor payload:

```json
{
  "current": 2.5,
  "voltage": 220,
  "temperature": 35
}
```

The backend processes the incoming measurements and updates the monitoring data.

*Additional endpoints depend on the implemented backend routes.*

## 9. Database and Data Synchronization

SmartDB uses Firebase Firestore to store monitoring information.

The backend acts as the communication layer between the hardware and database, while the mobile application retrieves monitoring information through the backend API.

This architecture helps maintain a centralized data-processing workflow and separates the mobile interface from hardware communication.

## 10. Project Development Status

The current prototype focuses on demonstrating the software monitoring workflow and system integration.

| Component | Status |
|---|---|
| React Native mobile application | Implemented |
| Backend API | Implemented |
| Firebase integration | Implemented |
| Simulated sensor readings | Working |
| Automatic mobile data updates | Working |
| Firebase reading storage | Working |
| Physical ESP32 sensor integration | In development |
| Thermal camera integration | In development |
| AI thermal anomaly detection | In development |
| Physical automatic circuit breaker control | In development |

Some hardware-related features are still under development. Simulated sensor readings are currently used to demonstrate the software monitoring, data synchronization, and alert workflow.

## 11. Future Improvements

- Complete ESP32 and physical sensor integration.
- Improve real-time monitoring and data synchronization.
- Complete thermal camera integration.
- Improve AI-based thermal anomaly detection.
- Implement and validate automatic circuit breaker control.
- Improve historical data visualization and reporting.
- Enhance mobile application usability and security.

## 12. Project Objective

SmartDB aims to provide an accessible and intelligent electrical safety monitoring solution by combining IoT technology, cloud-based data management, and mobile application development.

The project focuses on improving electrical hazard awareness through continuous monitoring, early anomaly detection, and timely safety notifications.

---

**SmartDB – Intelligent Electrical Safety Monitoring System**