import { db, schema } from "@/lib/db";

export type NotifyInput = {
  userId: string;
  type: string;
  title: string;
  body?: string | null;
  link?: string | null;
};

export async function notify(input: NotifyInput): Promise<void> {
  try {
    await db.insert(schema.notifications).values({
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body ?? null,
      link: input.link ?? null,
    });
  } catch (e) {
    console.error("[notify_fail]", input.type, e);
  }
}

export async function notifyMany(inputs: NotifyInput[]): Promise<void> {
  await Promise.all(inputs.map((i) => notify(i)));
}
