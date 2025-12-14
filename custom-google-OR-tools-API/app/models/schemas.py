from pydantic import BaseModel, Field
from typing import List, Optional


# ---------------- FIXED CALENDAR EVENTS ----------------

class FixedEvent(BaseModel):
    id: str = Field(..., description="Unique identifier")
    start: int = Field(..., description="Start time in minutes from day start")
    end: int = Field(..., description="End time in minutes from day start")


# ---------------- TASK / EVENT ----------------

class Task(BaseModel):
    id: str = Field(..., description="Unique identifier")
    duration: int = Field(
        ...,
        gt=0,
        description="Preferred duration in minutes"
    )
    priority: int = Field(
        ...,
        ge=1,
        le=5,
        description="Priority from 1 (low) to 5 (high)"
    )
    fixed: bool = Field(
        False,
        description="If true, duration is fixed and cannot change"
    )


# ---------------- SCHEDULING REQUEST ----------------

class ScheduleRequest(BaseModel):
    day_start: int = Field(
        ...,
        description="Day start in minutes (e.g. 8:00 = 480)"
    )
    day_end: int = Field(
        ...,
        description="Day end in minutes (e.g. 22:00 = 1320)"
    )

    fixed_events: List[FixedEvent] = Field(
        default_factory=list,
        description="Externally fixed calendar events"
    )

    tasks: List[Task] = Field(
        ...,
        description="Tasks to be scheduled"
    )


# ---------------- API RESPONSE ----------------

class ScheduledTask(BaseModel):
    task_id: str
    start: int
    end: int
    duration: int
    changed: bool


class ScheduleOption(BaseModel):
    label: str
    schedule: List[ScheduledTask]


class ScheduleResponse(BaseModel):
    options: List[ScheduleOption]
