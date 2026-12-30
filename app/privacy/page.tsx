export const metadata = {
  title: 'Privacy Policy',
  description: 'Privacy Policy for Khabar Darjeeling — how we collect, use, and protect your information.',
  alternates: { canonical: 'https://khabardarjeeling.in/privacy' }
};

export default function PrivacyPage() {
  return (
    <div style={{ minHeight: '100vh', background: '#fff', padding: '40px 20px 100px' }}>
      <div style={{ maxWidth: '760px', margin: '0 auto' }}>
        <a href="/" style={{ color: '#c41e3a', textDecoration: 'none', fontSize: '14px', fontWeight: 700 }}>← Back to Home</a>
        <h1 style={{ fontSize: '32px', fontWeight: 800, color: '#1a1a1a', margin: '16px 0 8px' }}>Privacy Policy</h1>
        <p style={{ color: '#888', fontSize: '14px', marginBottom: '32px' }}>Last updated: {new Date().getFullYear()}</p>

        <div style={{ color: '#333', fontSize: '16px', lineHeight: 1.7 }}>
          <p>Khabar Darjeeling ("we", "our", "us") operates the website khabardarjeeling.in. This page explains how we handle your information when you use our news platform.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Information We Collect</h2>
          <p>When you create an account, we collect your name, email address, and any profile details you choose to add (photo, bio). When you read articles, comment, like, or bookmark, we store this activity to power your profile, followers, and personalized experience. We may also collect basic technical data such as device type and browser for security and analytics.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>How We Use Your Information</h2>
          <p>We use your information to provide and improve the service, display your profile and contributions, respond to your messages, keep the platform secure, and understand how readers use the site so we can make it better.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Cookies</h2>
          <p>We use cookies to keep you logged in and to remember your preferences. Third-party services we use, including advertising and analytics partners, may also set cookies to serve relevant content and measure performance. You can control cookies through your browser settings.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Push Notifications</h2>
          <p>Users can opt in to receive browser push notifications about new articles and updates. When you subscribe, we collect your browser endpoint, encryption keys (p256dh and auth token), and user ID to deliver notifications. Push subscriptions can be disabled at any time from your browser settings or by clicking the notification bell on our site. We do not share push subscription data with third parties.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Khabar Darjeeling Android App</h2>
          <p>The Khabar Darjeeling app for Android shows the same articles as this website. Stories you save in the app are stored only on your phone and are never sent to us. If you allow notifications, the app sends us a notification token for your device (a random identifier created by Google Firebase Cloud Messaging), the app version and the platform, so we can send you breaking news alerts. We do not link this token to your name, email or account. Notifications are delivered through Google Firebase Cloud Messaging. You can turn them off at any time in your phone's settings, or remove the token by uninstalling the app. If the app hits an error, it sends us a report with the error message, the place in the app's code, the screen name, the app version, your Android version and your phone model, so we can fix it. These reports contain no name, email or account, and we delete them after 90 days without a repeat. The app has no ads and no analytics tracking. If you log in on khabardarjeeling.in inside the app, the rest of this policy applies as it does on the website.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Games and App Reviews</h2>
          <p>To play Simon Speed for the leaderboard or to rate apps in Khabar Apps, you create a player account with an in-game name, your mobile number and a 4-digit PIN. Your in-game name, scores, ratings and comments are shown publicly. Your mobile number is never shown publicly; we use it only to identify your account and to contact you if you win a competition. Your PIN is stored in scrambled (hashed) form, so we cannot read it. To delete your player account, contact us using the details below.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Advertising</h2>
          <p>We may display advertisements served by third-party ad networks such as Google AdSense. These partners may use cookies and similar technologies to show ads based on your visits to this and other websites. Google's use of advertising cookies enables it and its partners to serve ads based on your visit to our site. You can opt out of personalized advertising by visiting Google's Ads Settings.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Third-Party Services</h2>
          <p>We rely on trusted providers to run the platform, including Cloudflare for data storage, authentication, security and delivery, Vercel for hosting, and Google Firebase Cloud Messaging for app notifications. These providers process data only as needed to operate the service.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Your Rights</h2>
          <p>You can access, update, or delete your account information at any time from your profile. To request full deletion of your data, contact us at the email below.</p>

          <h2 id="delete-account" style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Delete Your Account</h2>
          <p>To delete your Khabar Darjeeling account (website or app), email <a href="mailto:contact@khabardarjeeling.in" style={{ color: '#c41e3a' }}>contact@khabardarjeeling.in</a> from the email address you signed up with and ask us to delete your account. We delete your account, profile, bookmarks, likes, follows and push subscriptions within 30 days. Articles, comments or poems you have published may be removed or kept without your name, as you choose. App notification tokens are not linked to accounts; uninstalling the app stops notifications.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Children's Privacy</h2>
          <p>Our service is not directed to children under 13, and we do not knowingly collect their personal information.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Changes to This Policy</h2>
          <p>We may update this Privacy Policy from time to time. Changes will be posted on this page with an updated date.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Data Retention</h2>
          <p>We retain your account data for as long as your account is active. If you delete your account, we remove your personal data within 30 days, except where required by law.</p>

          <h2 style={{ fontSize: '20px', fontWeight: 800, color: '#c41e3a', margin: '28px 0 10px' }}>Contact</h2>
          <p>For any questions about this Privacy Policy, email us at <a href="mailto:contact@khabardarjeeling.in" style={{ color: '#c41e3a' }}>contact@khabardarjeeling.in</a>.</p>
        </div>
      </div>
    </div>
  );
}
