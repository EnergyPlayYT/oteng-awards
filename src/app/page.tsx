import HomeClient from "./HomeClient";

export const dynamic = "force-dynamic";

export default function Home() {
  return <HomeClient channelUrl={process.env.NEXT_PUBLIC_TWITCH_CHANNEL_URL || "https://www.twitch.tv/oteng77"} />;
}
