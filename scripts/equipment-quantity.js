// Shared by the character and vehicle equipment rows. The input deliberately
// has no form name so the actor sheet cannot submit it as an actor field.
export async function updateItemCount(actor, ev) {
  ev.stopPropagation();
  const input = ev.currentTarget;
  const item = actor.items.get(input.dataset.itemId);
  if (!item || item.system.category !== "other") return;
  const count = input.valueAsNumber;
  const capacity = item.system.shots;
  const reset = () => { input.value = item.system.shotsRemaining ?? capacity ?? ""; };
  if (!item.isOwner) return reset();
  if (!Number.isSafeInteger(count) || count < 0 ||
      (capacity != null && capacity !== "" && count > Number(capacity))) {
    reset();
    ui.notifications.warn("Enter a whole count from zero to the starting quantity.");
    return;
  }
  try {
    await item.update({ "system.shotsRemaining": count });
  } catch (error) {
    reset();
    ui.notifications.error(error.message);
  }
}
