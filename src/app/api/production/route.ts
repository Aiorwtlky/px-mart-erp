import { NextResponse } from "next/server";
import { operation } from "@/lib/guard";
import {
  createAndApproveStockCount,
  submitPurchase,
  changeDocument,
  editMaster,
  approvePurchase,
  approveStockCount,
  createProduct, correctExpiry,
  createPurchaseAndReceive,
  createSupplier,
  replenishToSalesFloor,
} from "@/services/production.service";

export async function POST(req: Request) {
  return operation(req, "production", async (body) => {
    try {
      switch (body.action) {
        case "edit_product":
        case "edit_supplier":
          await editMaster(body.action, body.payload);
          return NextResponse.json({ message: "已更新主檔" });
        case "correct_expiry":
          return NextResponse.json({data:await correctExpiry(body.payload),message:"已更正批號效期，請重新確認惜食光貼標"});
        case "create_product": {
          const prod = await createProduct(body.payload);
          return NextResponse.json({
            message: `商品主檔「${prod.name}」(${prod.id}) 已建立。`,
            data: prod,
          });
        }
        case "create_supplier": {
          const sup = await createSupplier(body.payload);
          return NextResponse.json({
            message: `供應商「${sup.name}」(${sup.id}) 已建立。`,
            data: sup,
          });
        }
        case "send_purchase":
        case "reject_purchase":
        case "cancel_purchase":
        case "reject_count":
        case "toggle_product":
        case "toggle_supplier":
          await changeDocument(body.action, body.payload.id);
          return NextResponse.json({ message: "已更新" });
        case "save_purchase":
          await submitPurchase(body.payload, true);
          return NextResponse.json({ message: "草稿已儲存" });
        case "submit_purchase":
        case "approve_purchase":
        case "approve_count": {
          const data =
            body.action === "submit_purchase"
              ? await submitPurchase(body.payload)
              : body.action === "approve_purchase"
                ? await approvePurchase(body.payload.id)
                : await approveStockCount(
                    body.payload.id,
                    body.payload.approved_by,
                  );
          return NextResponse.json({ message: `單據 ${data.id} 已更新`, data });
        }
        case "purchase_receive": {
          const res = await createPurchaseAndReceive(body.payload);
          return NextResponse.json({
            message: `採購驗收 ${res.receiving.id} 完成（允收 ${res.receiving.accepted_qty}），合格品已入庫。`,
            data: res,
          });
        }
        case "replenish": {
          const rec = await replenishToSalesFloor(body.payload);
          return NextResponse.json({
            message: `補貨單 ${rec.id} 完成：倉庫調撥 ${rec.replenishment_qty} 件至賣場陳列。`,
            data: rec,
          });
        }
        case "stock_count": {
          const sc = await createAndApproveStockCount(body.payload);
          return NextResponse.json({
            message:
              sc.count_status === "PENDING_APPROVAL"
                ? `盤點單 ${sc.id} 已送審`
                : `盤點單 ${sc.id} 已覆核`,
            data: sc,
          });
        }
        default:
          return NextResponse.json(
            { error: "未知的生產模組操作" },
            { status: 400 },
          );
      }
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "生產模組處理失敗" },
        { status: 400 },
      );
    }
  });
}
