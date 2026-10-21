import { handle, intParam, ok, requireApiUser } from "@/lib/api";
import { listNotifications, notificationSummary } from "@/lib/notifications";

export async function GET(request: Request) {
  return handle(async () => {
    await requireApiUser("whatsapp.view");
    const params = new URL(request.url).searchParams;
    const [result, summary] = await Promise.all([
      listNotifications({
        q: params.get("q"),
        status: params.get("status"),
        event: params.get("event"),
        page: intParam(params.get("page"), 1, 1),
        pageSize: intParam(params.get("pageSize"), 20, 1, 100),
      }),
      notificationSummary(),
    ]);
    return ok({ ...result, summary });
  });
}
