import { expect, it } from "vitest";
import { draftSchemas } from "../draft-schemas";

const task = {
  newTitle: "Review",
  newDescription: "",
  newDueDate: "2026-12-09",
  newClientName: "Example",
  newStatus: "todo",
  newPriority: "low",
  newCategory: "Design",
  newIsOutsourced: false,
  newOutsourcedVendor: "",
  newOutsourceBudget: "",
};

it("restores earlier task drafts and preserves event timing on new drafts", () => {
  expect(draftSchemas.task.parse(task).newRecordType).toBe("task");
  const event = {
    ...task,
    newRecordType: "event",
    newStartTime: "14:30",
    newEndTime: "15:30",
    newEventLocation: "Studio",
    newEventColor: "cyan",
  };
  expect(draftSchemas.task.parse(event)).toMatchObject(event);
  expect(
    draftSchemas.task.safeParse({ ...task, newPriority: "invalid" }).success,
  ).toBe(false);
});

it.each(Object.entries(draftSchemas))(
  "rejects invalid %s draft content before updating any field",
  (_, schema) => {
    expect(schema.safeParse({ newTitle: [], currency: "AAA" }).success).toBe(
      false,
    );
  },
);
