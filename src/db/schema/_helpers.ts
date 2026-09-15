import { timestamp } from "drizzle-orm/pg-core";

/** Standard audit timestamps shared by every table. */
export const timestamps = {
  createdAt: timestamp({ withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true, mode: "date" })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date()),
};

export const tz = () => timestamp({ withTimezone: true, mode: "date" });
