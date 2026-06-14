from datetime import datetime, timezone

from fastapi import HTTPException

from app.data.store import store
from app.models.domain import Court, PriceAdjustment, TimeSlot
from app.schemas import CourtCreate, PriceAdjustmentCreate, TimeSlotCreate, TimeSlotUpdate


def list_courts() -> list[Court]:
    return list(store.courts.values())


def create_court(payload: CourtCreate) -> Court:
    court_id = max(store.courts.keys(), default=0) + 1
    court = Court(id=court_id, **payload.model_dump())
    store.courts[court_id] = court
    return court


def list_time_slots(date: str | None = None, court_id: int | None = None) -> list[TimeSlot]:
    slots = list(store.time_slots.values())
    if date:
        slots = [slot for slot in slots if slot.date == date]
    if court_id:
        slots = [slot for slot in slots if slot.court_id == court_id]
    return sorted(slots, key=lambda slot: (slot.date, slot.court_id, slot.label))


def create_time_slot(payload: TimeSlotCreate) -> TimeSlot:
    if payload.court_id not in store.courts:
        raise HTTPException(status_code=404, detail="场地不存在")
    slot_id = store.next_slot_id()
    slot = TimeSlot(id=slot_id, status="available", **payload.model_dump())
    store.time_slots[slot_id] = slot
    return slot


def update_time_slot(slot_id: int, payload: TimeSlotUpdate) -> TimeSlot:
    slot = store.time_slots.get(slot_id)
    if not slot:
        raise HTTPException(status_code=404, detail="时段不存在")
    update_data = payload.model_dump(exclude_unset=True)
    next_status = update_data.get("status")
    if slot.status == "booked" and next_status and next_status != "booked":
        raise HTTPException(status_code=409, detail="已预约时段不可直接变更状态")
    updated = slot.model_copy(update=update_data)
    store.time_slots[slot_id] = updated
    return updated


def list_price_adjustments(status: str | None = None) -> list[PriceAdjustment]:
    adjustments = list(store.price_adjustments.values())
    if status:
        adjustments = [adj for adj in adjustments if adj.status == status]
    return sorted(adjustments, key=lambda adj: adj.id, reverse=True)


def create_price_adjustment(payload: PriceAdjustmentCreate) -> PriceAdjustment:
    slot = store.time_slots.get(payload.slot_id)
    if not slot:
        raise HTTPException(status_code=404, detail="时段不存在")
    adj_id = store.next_adjustment_id()
    now = datetime.now(timezone.utc).isoformat()
    adjustment = PriceAdjustment(
        id=adj_id,
        slot_id=payload.slot_id,
        original_price=slot.price,
        proposed_price=payload.proposed_price,
        reason=payload.reason,
        status="pending",
        created_at=now,
    )
    store.price_adjustments[adj_id] = adjustment
    return adjustment


def review_price_adjustment(adj_id: int, action: str) -> PriceAdjustment:
    adjustment = store.price_adjustments.get(adj_id)
    if not adjustment:
        raise HTTPException(status_code=404, detail="调价申请不存在")
    if adjustment.status != "pending":
        raise HTTPException(status_code=409, detail="该申请已处理")
    now = datetime.now(timezone.utc).isoformat()
    if action == "approve":
        slot = store.time_slots.get(adjustment.slot_id)
        if not slot:
            raise HTTPException(status_code=404, detail="对应时段不存在")
        updated_slot = slot.model_copy(update={"price": adjustment.proposed_price})
        store.time_slots[adjustment.slot_id] = updated_slot
        new_status = "approved"
    else:
        new_status = "rejected"
    updated_adj = adjustment.model_copy(update={"status": new_status, "reviewed_at": now})
    store.price_adjustments[adj_id] = updated_adj
    return updated_adj
