from ortools.sat.python import cp_model

def generate_best_schedules(data):
    return [
        {"label": "Balanced", "schedule": solve_schedule(data, "balanced")},
        {"label": "Priority First", "schedule": solve_schedule(data, "priority_first")},
        {"label": "Least Disruption", "schedule": solve_schedule(data, "least_disruption")}
    ]


def solve_schedule(data, mode="balanced"):
    model = cp_model.CpModel()

    day_start = data["day_start"]
    day_end = data["day_end"]

    intervals = []
    task_vars = {}

    # ---------------- TASKS ----------------
    for task in data["tasks"]:
        start = model.NewIntVar(day_start, day_end, f"{task['id']}_start")

        base_duration = task["duration"]

        if task.get("fixed", False):
            duration = model.NewConstant(base_duration)
        else:
            # Allow +- 50% change (soft, not strict)
            max_adjust = base_duration // 2

            adjustment = model.NewIntVar(
                -max_adjust,
                max_adjust,
                f"{task['id']}_adjust"
            )
            duration = model.NewIntVar(
                base_duration - max_adjust,
                base_duration + max_adjust,
                f"{task['id']}_duration"
            )
            model.Add(duration == base_duration + adjustment)

        end = model.NewIntVar(day_start, day_end, f"{task['id']}_end")
        model.Add(end == start + duration)

        interval = model.NewIntervalVar(
            start, duration, end, f"{task['id']}_interval"
        )

        task_vars[task["id"]] = {
            "start": start,
            "end": end,
            "duration": duration,
            "base": base_duration,
            "priority": task["priority"],
            "fixed": task.get("fixed", False)
        }

        intervals.append(interval)

    # ---------------- FIXED EVENTS ----------------
    for fe in data.get("fixed_events", []):
        fixed_interval = model.NewIntervalVar(
            fe["start"],
            fe["end"] - fe["start"],
            fe["end"],
            f"fixed_{fe['id']}"
        )
        intervals.append(fixed_interval)

    model.AddNoOverlap(intervals)

    # ---------------- OBJECTIVE ----------------
    objective_terms = []

    for var in task_vars.values():
        priority = var["priority"]

        # Prefer earlier placement
        time_score = (day_end - var["start"])

        # Penalize deviation from base duration
        deviation = model.NewIntVar(
            0, day_end, f"{var['base']}_deviation"
        )
        model.AddAbsEquality(
            deviation, var["duration"] - var["base"]
        )

        # High priority → lower penalty
        deviation_penalty = deviation * (6 - priority)

        if mode == "priority_first":
            score = time_score * priority - deviation_penalty

        elif mode == "least_disruption":
            score = -deviation_penalty + var["start"]

        else:  # balanced
            score = (time_score * priority) - deviation_penalty

        objective_terms.append(score)

    model.Maximize(sum(objective_terms))

    # ---------------- SOLVE ----------------
    solver = cp_model.CpSolver()
    solver.parameters.max_time_in_seconds = 2
    solver.parameters.num_search_workers = 8

    status = solver.Solve(model)
    if status not in (cp_model.OPTIMAL, cp_model.FEASIBLE):
        return None

    # ---------------- OUTPUT ----------------
    result = []
    for task_id, var in task_vars.items():
        result.append({
            "task_id": task_id,
            "start": solver.Value(var["start"]),
            "end": solver.Value(var["end"]),
            "duration": solver.Value(var["duration"]),
            "changed": solver.Value(var["duration"]) != var["base"]
        })

    return result