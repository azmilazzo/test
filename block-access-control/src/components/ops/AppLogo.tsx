import { useQuery } from "@tanstack/react-query";
import { fetchSetting } from "@/lib/ops";
import { LOGO_DATA_URI } from "@/assets/tengah-logo-data";

export const LOGO_SETTING_KEY = "dashboard_logo";

export function useLogo() {
  return useQuery({
    queryKey: ["setting", LOGO_SETTING_KEY],
    queryFn: () => fetchSetting(LOGO_SETTING_KEY),
  });
}

export function AppLogo({ size = 36 }: { size?: number }) {
  const { data } = useLogo();
  const src = data ?? LOGO_DATA_URI;
  return (
    <img
      src={src}
      alt="Tengah Ops logo"
      width={size}
      height={size}
      style={{
        width: size,
        height: size,
        borderRadius: 8,
        objectFit: "cover",
        flexShrink: 0,
      }}
    />
  );
}
