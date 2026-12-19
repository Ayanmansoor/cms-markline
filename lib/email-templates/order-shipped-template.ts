import { escapeHtml, safeUrl } from './escape'

export interface OrderShippedEmailData {
  orderId: string
  displayId: string
  customerName: string
  courierName?: string | null
  awbCode?: string | null
  trackingUrl?: string | null
}

export function generateOrderShippedEmailHtml(data: OrderShippedEmailData): string {
  const displayId = escapeHtml(data.displayId)
  const courier = escapeHtml(data.courierName || 'Courier partner')
  const awb = escapeHtml(data.awbCode || 'Will be updated soon')
  const trackingUrl = escapeHtml(safeUrl(data.trackingUrl))
  const customerName = escapeHtml(data.customerName || 'Valued Customer')

  return `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Your Order Has Shipped</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      background-color: #f8fafc;
      margin: 0;
      padding: 0;
      color: #1e293b;
    }
    .container {
      max-width: 600px;
      margin: 30px auto;
      background-color: #ffffff;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
      border: 1px solid #e2e8f0;
    }
    .header {
      background-color: #0f172a;
      padding: 32px 24px;
      text-align: center;
    }
    .header h1 {
      color: #ffffff;
      margin: 0;
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.5px;
    }
    .header p {
      color: #94a3b8;
      margin: 8px 0 0 0;
      font-size: 13px;
      font-weight: 500;
    }
    .content {
      padding: 32px 28px;
    }
    .greeting {
      font-size: 16px;
      font-weight: 700;
      color: #0f172a;
      margin-bottom: 12px;
    }
    .message {
      font-size: 14px;
      line-height: 1.6;
      color: #475569;
      margin-bottom: 24px;
    }
    .badge-card {
      background-color: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 12px;
      padding: 16px 20px;
      margin-bottom: 24px;
    }
    .badge-card p {
      margin: 0;
      font-size: 13px;
      color: #166534;
      font-weight: 600;
    }
    .details-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 24px;
    }
    .details-table td {
      padding: 12px 0;
      border-bottom: 1px solid #f1f5f9;
      font-size: 13px;
    }
    .details-table td.label {
      color: #64748b;
      font-weight: 600;
      width: 40%;
    }
    .details-table td.value {
      color: #0f172a;
      font-weight: 700;
      text-align: right;
    }
    .notice-box {
      background-color: #f0fdf4;
      border: 1px solid #bbf7d0;
      border-radius: 12px;
      padding: 16px 20px;
      font-size: 13px;
      color: #166534;
      line-height: 1.5;
    }

    .btn {
      display: inline-block;
      background-color: #0f172a;
      color: #ffffff !important;
      text-decoration: none;
      font-size: 13px;
      font-weight: 700;
      padding: 12px 22px;
      border-radius: 10px;
    }
    .footer {
      background-color: #f8fafc;
      padding: 24px;
      text-align: center;
      border-top: 1px solid #e2e8f0;
      font-size: 12px;
      color: #94a3b8;
    }
    .footer a {
      color: #3b82f6;
      text-decoration: none;
    }
  </style>

</head>
<body>
  <div class="container">
    <div class="header">
      <h1>MARKLINE</h1>
      <p>Shipping Update</p>
    </div>

    <div class="content">
      <div class="greeting">Hello ${customerName},</div>
      <div class="message">
        Good news. Your order <strong>${displayId}</strong> has been handed over to the courier and is on its way to you.
      </div>

      <div class="badge-card">
        <p>Status: <strong>SHIPPED</strong></p>
      </div>

      <table class="details-table">
        <tr>
          <td class="label">Order Number</td>
          <td class="value">${displayId}</td>
        </tr>
        <tr>
          <td class="label">Courier</td>
          <td class="value">${courier}</td>
        </tr>
        <tr>
          <td class="label">AWB / Tracking Number</td>
          <td class="value">${awb}</td>
        </tr>
      </table>

      ${trackingUrl ? `<p style="text-align:center;margin:0 0 8px 0;"><a class="btn" href="${trackingUrl}">Track your shipment</a></p>` : ''}
    </div>

    <div class="footer">
      <p>If you have any questions, feel free to reply to this email or contact customer support.</p>
      <p>&copy; ${new Date().getFullYear()} Markline. All rights reserved.</p>
    </div>
  </div>
</body>
</html>
  `
}
