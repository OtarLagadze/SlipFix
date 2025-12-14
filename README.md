# SlipFix

SlipFix is an **adaptive scheduling platform** that intelligently plans tasks and events around fixed commitments. It combines a modern frontend with a Python optimization backend (powered by Google OR-Tools) and optional Google Calendar sync to automatically generate realistic, flexible daily or weekly schedules.

The core idea is simple:

* **You describe your day** (working hours, fixed events, tasks, priorities)
* **SlipFix finds the best schedule** that fits everything, adapts durations proportionally, and avoids overload

---

## ✨ Key Features

* 🧠 **Smart scheduling algorithm** using constraint programming (OR-Tools)
* 📅 **Fixed & flexible events** with priorities
* ⏱️ **Adaptive task durations** (shorten/lengthen proportionally when needed)
* 🔁 **Google Calendar import / export / sync**
* 🌐 **API-first backend** (easy to consume from any frontend)
* 🖥️ **Modern frontend** (Lovable / Next.js compatible)
* 🧪 **Testable with Postman** and local dev tools

---

## 🧠 Scheduling Model (Concept)

The backend API accepts a structure like:

```json
{
  "day_start": 480,
  "day_end": 1320,
  "fixed_events": [
    { "id": "standup", "start": 540, "end": 570 }
  ],
  "tasks": [
    { "id": "deep_work", "duration": 120, "priority": 5 },
    { "id": "email", "duration": 60, "priority": 2 }
  ]
}
```

### Rules

* Fixed events **never move**
* Tasks are scheduled **around fixed events**
* If space is limited:

  * High-priority tasks keep more of their duration
  * Low-priority tasks shrink proportionally
* No unrealistic compression or overextension

---

## 🚀 Backend Setup (Local)

### 1. Create virtual environment

```bash
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
```

### 2. Install dependencies

```bash
pip install -r requirements.txt
```

### 3. Run server

```bash
uvicorn app.main:app --reload
```

Server runs at:

```
http://127.0.0.1:8000
```

Swagger docs:

```
http://127.0.0.1:8000/docs
```

---

## 🧪 Testing the API

You can test scheduling endpoints using:

* **Swagger UI** (`/docs`)
* **Postman**
* **cURL**

Example:

```bash
curl -X POST http://127.0.0.1:8000/schedule \
  -H "Content-Type: application/json" \
  -d @example.json
```

---

## ☁️ Deployment

### Backend

* Designed to run on **Fly.io**, **Railway**, or **Docker-based hosts**
* Stateless API (easy to scale)

### Frontend

* Works with **Lovable**, **Next.js**, or any SPA
* Consumes SlipFix API directly

---

## 🔐 Authentication (Optional)

SlipFix can be run:

* Without auth (local / personal usage)
* With **session-based auth**
* With Google OAuth (for Calendar sync)

Auth is intentionally kept **simple and extensible**.

---

## 🔄 Google Calendar Integration

* Import calendars as **separate schedules**
* Sync changes both ways
* Detect new / updated / deleted events
* Rendering handled independently from internal schedules

---

## 🛠️ Tech Stack

**Backend**

* Python 3.11+
* FastAPI
* Google OR-Tools
* Uvicorn

**Frontend**

* Lovable / Next.js
* React

**Integrations**

* Google Calendar API

---

## 📌 Project Goals

* Build a **realistic planner**, not a rigid one
* Prioritize **human-like schedules**
* Make the system **API-driven & extensible**
* Allow future integrations (Telegram bot, n8n, agents)

---

## 🧠 Future Ideas

* 🤖 AI agent to negotiate schedules
* 💬 Chat-based planning ("Plan my week")
* 📱 Telegram / WhatsApp control
* 📊 Schedule quality metrics
* 🔄 Continuous re-optimization during the day

---

## 👤 Author

Otar Lagadze,
Akaki Khachapuridze,
Amiran Chubinidze