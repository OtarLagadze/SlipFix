from fastapi import FastAPI, HTTPException
from app.models.schemas import ScheduleRequest
from app.solver.scheduler import generate_best_schedules

app = FastAPI(
    title="Slipfix Scheduler API",
    version="1.0.0"
)

@app.get("/")
def health():
    return {"status": "ok"}

@app.post("/schedule")
def schedule(data: ScheduleRequest):
    result = generate_best_schedules(data.dict())

    if not result:
        raise HTTPException(
            status_code=400,
            detail="No feasible schedule for given input"
        )

    return {"options": result}
