import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Page } from '../components/common';
import { Girl } from '../components/Girl';

export function OrderCreated() {
  const { tracking = '' } = useParams();
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(tracking);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <Page>
      <Girl pose="laugh" says="Thank you! Please save your tracking number." />
      <div className="card center created">
        <h1>Order placed!</h1>
        <p>Your tracking number is</p>
        <div className="tracking-number">{tracking}</div>
        <button className="btn secondary" onClick={copy}>
          {copied ? 'Copied' : 'Copy'}
        </button>
        <p className="warn">
          Save this number. It is the only way to come back to your order, pay, and chat with the owner. You don’t need
          an account.
        </p>
        <Link to={`/track/${tracking}`} className="btn primary big">
          View order status
        </Link>
      </div>
    </Page>
  );
}
