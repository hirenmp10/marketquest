import { privacyNoticeVersion } from "@/lib/privacy";
import { PageHead } from "./shared";

const contactName = process.env.NEXT_PUBLIC_MQ_PRIVACY_NAME?.trim();
const contactEmail = process.env.NEXT_PUBLIC_MQ_PRIVACY_EMAIL?.trim();

export default function PrivacyNotice() {
  return (
    <>
      <PageHead
        eyebrow="MARKETQUEST"
        title="Terms & privacy"
        sub={"Privacy notice " + privacyNoticeVersion}
      />
      <section className="panel feature prose">
        <h2>Learning and virtual trading</h2>
        <p>
          MarketQuest is a financial education app for learners in India.
          The market, prices and money are fictional. MarketQuest does not take
          deposits, pay prizes or place real trades.
        </p>
        <h2>What we use and why</h2>
        <p>
          We use your email for account access, confirmation and recovery.
          We store your nickname, study preferences, quiz results, notes and
          virtual transactions to save your work and choose suitable practice.
          We use limited service logs for security and reliability. Keep real
          financial and identity details out of notes and exercises.
        </p>
        <h2>Younger learners</h2>
        <p>
          If you are under 18, a parent or legal guardian needs to arrange
          your workspace. The operator verifies the adult and records their
          consent before enrollment. The adult supplies their own email.
          The learner can use a nickname. Please do not upload identity
          documents or enter a child’s legal name or date of birth.
        </p>
        <p>
          Guardian-managed learning stays private. League sharing is optional
          for verified adults. League members see nicknames, learning points,
          and badge counts only when the adult chooses to share them. We do not use targeted ads. Production lessons
          and mentor answers use MarketQuest curriculum.
        </p>
        <h2>Device notifications</h2>
        <p>Verified adults can opt in from Profile &amp; settings. To deliver messages to a subscribed device, we store its browser push address and keys in encrypted form. Browser push services receive a short encrypted message with a generic reminder. You can disconnect a device or turn off delivery on all devices. Unused subscriptions expire after 60 days.</p>
        <h2>Your choices</h2>
        <p>
          In Profile &amp; settings you can correct preferences, withdraw
          league sharing or delete your account. For access or correction
          requests, consent withdrawal, or a privacy complaint, contact the
          operator. A guardian can use the same contact to withdraw consent
          or request deletion.
        </p>
        {contactName && contactEmail ? (
          <p>
            Privacy contact · {contactName} ·{" "}
            <a className="textlink" href={"mailto:" + contactEmail}>{contactEmail}</a>
          </p>
        ) : (
          <p>Contact the MarketQuest operator who invited you before enrolling a younger learner.</p>
        )}
      </section>
    </>
  );
}
