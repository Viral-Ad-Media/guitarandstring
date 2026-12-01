import Link from "next/link";
import "../admin/admin.css";
import { site } from "@/lib/site";

/** wp-login.php look: grey page, round site logo, white box, links underneath. */
export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="login">
      <h1>
        <Link href="/" aria-label={`Powered by ${site.name}`}>
          <span className="login-logo" aria-hidden="true">G<small>&amp;</small>S</span>
        </Link>
      </h1>
      {children}
      <p id="backtoblog"><Link href="/">← Go to {site.name}</Link></p>
    </div>
  );
}
