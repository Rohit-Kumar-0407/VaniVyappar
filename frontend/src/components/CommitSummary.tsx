import type { CommitOut } from '../types/api';
import fakeUpiQr from '../assets/fake-upi-qr.png';

export interface InvoiceItem {
  name: string;
  hindiName?: string;
  quantity: string;
  rate: number;
  amount: number;
}

export interface InvoiceData {
  storeName: string;
  storeAddress: string;
  gstin: string;
  contact: string;
  orderType: string;
  dateStr: string;
  customerName: string;
  customerPhone: string;
  paymentMethod: string;
  dispatchSlot: string;
  items: InvoiceItem[];
  subtotal: number;
  discount: number;
  grandTotal: number;
}

export const SAMPLE_INVOICE: InvoiceData = {
  storeName: 'Shri Ganesh Kirana & General Store',
  storeAddress: 'Shop No. 4, Main Market, Subhash Chowk, Ward 12, Pune - 411002',
  gstin: '27AABCS1429B1Z8',
  contact: '+91 98201 44521',
  orderType: 'Short Order',
  dateStr: 'Today, 11:20 AM',
  customerName: 'Smt. Sunita Sharma',
  customerPhone: '+91 98765 12340',
  paymentMethod: 'CASH ON DELIVERY',
  dispatchSlot: 'Afternoon (12 PM – 4 PM)',
  items: [
    {
      name: 'Aashirvaad Sharbati Atta',
      hindiName: 'आशीर्वाद शरबती आटा',
      quantity: '5 kg',
      rate: 52,
      amount: 260,
    },
    {
      name: 'Tata Salt Vacuum Evaporated',
      hindiName: 'टाटा नमक',
      quantity: '2 packet',
      rate: 28,
      amount: 56,
    },
  ],
  subtotal: 316,
  discount: 10,
  grandTotal: 306,
};

export const SAMPLE_INVOICE_2: InvoiceData = {
  storeName: 'Shri Ganesh Kirana & General Store',
  storeAddress: 'Shop No. 4, Main Market, Subhash Chowk, Ward 12, Pune - 411002',
  gstin: '27AABCS1429B1Z8',
  contact: '+91 98201 44521',
  orderType: 'Large Order',
  dateStr: 'Today, 10:15 AM',
  customerName: 'Shri Rajesh Verma',
  customerPhone: '+91 98234 56789',
  paymentMethod: 'UPI / ONLINE PAID (GPay)',
  dispatchSlot: 'Morning Express (10 AM – 1 PM)',
  items: [
    {
      name: 'Fortune Sunlite Refined Sunflower Oil',
      hindiName: 'फॉर्च्यून सनफ्लावर तेल',
      quantity: '2 L',
      rate: 145,
      amount: 290,
    },
    {
      name: 'Madhur Pure & Hygienic Crystal Sugar',
      hindiName: 'मधुर शुद्ध चीनी',
      quantity: '5 kg',
      rate: 44,
      amount: 220,
    },
    {
      name: 'India Gate Basmati Rice Feast Rozzana',
      hindiName: 'बासमती चावल',
      quantity: '1 kg',
      rate: 95,
      amount: 95,
    },
    {
      name: 'Maggi 2-Minute Masala Noodles 4-Pack',
      hindiName: 'मैगी नूडल्स',
      quantity: '1 pack',
      rate: 55,
      amount: 55,
    },
  ],
  subtotal: 660,
  discount: 30,
  grandTotal: 630,
};

interface CommitSummaryProps {
  commit: CommitOut;
  invoice?: InvoiceData;
  onUndo?: () => void;
  busy?: boolean;
  onRecordNext?: () => void;
  onViewDeliveries?: () => void;
  onPrint?: () => void;
  onShareWhatsApp?: () => void;
}

export function CommitSummary({
  commit,
  invoice: customInvoice,
  onUndo,
  busy = false,
  onRecordNext,
  onViewDeliveries,
  onPrint,
  onShareWhatsApp,
}: CommitSummaryProps) {
  const undone = Boolean(commit.undoneAt || commit.status === 'undone');

  // Extract or fall back to realistic wholesale invoice data
  const invoice = customInvoice ?? SAMPLE_INVOICE;

  function handleDefaultPrint() {
    if (onPrint) {
      onPrint();
    } else {
      window.print();
    }
  }

  function handleDefaultWhatsApp() {
    if (onShareWhatsApp) {
      onShareWhatsApp();
    } else {
      const msg = `*${invoice.storeName}*\nOrder confirmed for ${invoice.customerName}\nTotal: ₹${invoice.grandTotal} (${invoice.paymentMethod})\nDelivery: ${invoice.dispatchSlot}`;
      const url = `https://api.whatsapp.com/send?text=${encodeURIComponent(msg)}`;
      window.open(url, '_blank');
    }
  }

  return (
    <section className="commit-summary-section" aria-label="Commit summary">
      {/* Invoice Receipt Card */}
      <div className="receipt-card">
        {/* Header: Store Info & Order Badge */}
        <div className="receipt-header">
          <div className="receipt-header-left">
            <h3 className="receipt-store-name">{invoice.storeName}</h3>
            <p className="receipt-store-address">{invoice.storeAddress}</p>
            <p className="receipt-store-gst">
              GSTIN: {invoice.gstin} • Contact: {invoice.contact}
            </p>
          </div>
          <div className="receipt-header-right">
            <span className="receipt-badge-pill">
              <span aria-hidden="true">⚡</span> {invoice.orderType}
            </span>
            <span className="receipt-date-time">Date: {invoice.dateStr}</span>
          </div>
        </div>

        <hr className="receipt-divider-dashed" />

        {/* Customer & Dispatch Meta */}
        <div className="receipt-meta-grid">
          <div className="receipt-meta-col-left">
            <span className="receipt-meta-label">Customer Details:</span>
            <strong className="receipt-meta-value">{invoice.customerName}</strong>
            <span className="receipt-meta-sub">{invoice.customerPhone}</span>
          </div>
          <div className="receipt-meta-col-right">
            <span className="receipt-meta-label">Payment &amp; Dispatch:</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
              {invoice.paymentMethod.includes('UPI') && (
                <img
                  src={fakeUpiQr}
                  alt="UPI QR"
                  title="Scan / Verified UPI QR Payment"
                  style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '5px',
                    border: '1.5px solid #2bb78c',
                    padding: '1px',
                    background: '#ffffff',
                    flexShrink: 0,
                    boxShadow: '0 1px 4px rgba(0,0,0,0.12)',
                  }}
                />
              )}
              {invoice.paymentMethod.includes('PAID') ? (
                <span className="payment-badge payment-badge--paid" style={{ fontSize: '0.82rem', padding: '3px 8px' }}>
                  {invoice.paymentMethod}
                </span>
              ) : (
                <strong className="receipt-meta-value" style={{ margin: 0 }}>{invoice.paymentMethod}</strong>
              )}
            </div>
            <span className="receipt-dispatch-slot">{invoice.dispatchSlot}</span>
          </div>
        </div>

        {/* Items Table */}
        <table className="receipt-table">
          <thead>
            <tr>
              <th>Item</th>
              <th>Qty</th>
              <th>Rate</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item, idx) => (
              <tr key={idx}>
                <td>
                  <div className="receipt-item-title">{item.name}</div>
                  {item.hindiName ? (
                    <div className="receipt-item-hindi">{item.hindiName}</div>
                  ) : null}
                </td>
                <td>{item.quantity}</td>
                <td>₹{item.rate}</td>
                <td>₹{item.amount}</td>
              </tr>
            ))}
          </tbody>
        </table>

        {/* Totals Section */}
        <div className="receipt-totals">
          <div className="receipt-total-row">
            <span className="receipt-total-label">Subtotal:</span>
            <span className="receipt-total-value">₹{invoice.subtotal}</span>
          </div>
          {invoice.discount > 0 && (
            <div className="receipt-total-row receipt-total-row--discount">
              <span className="receipt-total-label">Discount:</span>
              <span className="receipt-total-value">-₹{invoice.discount}</span>
            </div>
          )}
          <div className="receipt-grand-total">
            <span className="receipt-grand-label">Grand Total:</span>
            <span className="receipt-grand-amount">₹{invoice.grandTotal}</span>
          </div>
        </div>

        {/* Receipt Footer Note */}
        <div className="receipt-footer-note">
          Thank you for choosing {invoice.storeName}! • Voice Order generated via Vani Vyapar
        </div>
      </div>

      {/* Action Buttons Below Receipt Card */}
      <div className="receipt-actions-bar">
        <button
          type="button"
          className="receipt-btn receipt-btn--print"
          onClick={handleDefaultPrint}
        >
          <span aria-hidden="true">🖨️</span>
          <span>Print Bill / KOT</span>
        </button>

        <button
          type="button"
          className="receipt-btn receipt-btn--whatsapp"
          onClick={handleDefaultWhatsApp}
        >
          <svg
            className="whatsapp-icon"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="#25D366"
            aria-hidden="true"
            style={{ flexShrink: 0 }}
          >
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
          </svg>
          <span>Share on WhatsApp</span>
        </button>

        <button
          type="button"
          className="receipt-btn receipt-btn--deliveries"
          onClick={onViewDeliveries}
        >
          <span aria-hidden="true">🚚</span>
          <span>View Deliveries</span>
        </button>

        <button
          type="button"
          className="receipt-btn receipt-btn--record"
          onClick={onRecordNext}
        >
          <span aria-hidden="true">🎙️</span>
          <span>Record Next Order</span>
        </button>
      </div>

      {/* Subtle Undo action if needed */}
      {onUndo && !undone ? (
        <div className="receipt-undo-wrap">
          <button
            type="button"
            className="receipt-undo-btn"
            onClick={onUndo}
            disabled={busy}
          >
            {busy ? 'Undoing commit…' : '↺ Undo this commit'}
          </button>
          <span className="muted" style={{ fontSize: '0.78rem' }}>
            Commit ID: {commit.id}
          </span>
        </div>
      ) : null}
    </section>
  );
}
