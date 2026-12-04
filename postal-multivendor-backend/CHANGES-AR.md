# تعديلات الباك إند (الطلب الحر + الدفع بالتحويل)

## الدفع بـ InstaPay / Vodafone Cash
- `placeOrder` بقى بيقبل `INSTAPAY` و`VODAFONE_CASH` ومعاهم `paymentProof` (رابط صورة التحويل). من غير صورة بيرفض.
- لما الأدمن يعمل `adminConfirmOrder` للأوردر ده بيتعلّم تلقائي `paymentVerified = true` و`paymentStatus = PAID`. معنى التأكيد إنه شاف الصورة.
- `adminVerifyPayment(id, verified, note)` عشان الأدمن يلغي التحقق بعدين لو الفلوس ماوصلتش.
- أي أوردر تحويل مش متأكد: ماحدش يقدر ينقله لـ PICKED / DELIVERED.
- السائق مبيحصّلش كاش على التحويل (الكاش بيتحسب بس لـ COD).

## الطلب الحر (من غير مطعم)
- `placeCustomOrder(request, address, orderDate, tipping)`: بيعمل أوردر بيروح للأدمن (`AWAITING_ADMIN`) وكاش عند الاستلام دايماً (السعر مجهول لحد ما السائق يشتري).
- `restaurant` بقى اختياري على الأوردر لو `isCustomOrder`.
- لما الأدمن يأكد: لو مدخلش سعر توصيل بياخد `CUSTOM_ORDER_BASE_FEE` (20).
- `riderAddOrderStop(id, name, paidAmount, receiptUrl, note)` و`riderRemoveOrderStop(id, stopId)`:
  - السائق المعيّن بس (أو أدمن)، والأوردر ASSIGNED أو PICKED.
  - السيرفر بيحسب: `orderAmount` = مجموع المدفوع، `deliveryCharges` = 20 + 5 × (عدد الأماكن − 1)، `total` = الاتنين + البقشيش.
  - لازم مكان واحد على الأقل قبل PICKED.
- `uploadReceiptImage(image)`: رفع صورة (إيصال أو صورة تحويل) لأي مستخدم مسجّل. `uploadImageToS3` القديم كان للأدمن/البائع بس.
- محفظة السائق: في الأوردر الحر السائق دفع من جيبه، فالكاش اللي عليه تسليمه = (الإجمالي − المشتريات)، والعمولة على سعر التوصيل بس.

## متغيرات البيئة الجديدة (.env.example)
`CUSTOM_ORDER_BASE_FEE=20`، `CUSTOM_ORDER_EXTRA_STOP_FEE=5`، `CUSTOM_ORDER_MAX_STOPS=10`

## لسه محتاج شغل في تطبيقات تانية
- **تطبيق العميل:** شاشة "اطلب أي حاجة" بتنادي `placeCustomOrder`، واختيار InstaPay/Vodafone Cash مع رفع صورة بـ `uploadReceiptImage` وبعدين `placeOrder(... paymentProof)`.
- **لوحة الأدمن:** عرض `paymentProof` و`customRequest` في صفحة الأوردرات اللي بانتظار التأكيد، وإخفاء خانة المطعم للطلب الحر.
