import "@fontsource-variable/manrope";
import "./style.css";
export const metadata = {
  title: "Sarvam Calls",
  description: "Private voice agent dashboard",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
