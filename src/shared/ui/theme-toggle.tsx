import { Moon, Sun } from "lucide-react"

import { useThemeStore } from "@/shared/theme"
import { Button } from "@/shared/ui/button"
import { useTranslate } from '@/shared/i18n/use-translate'

function ThemeToggle({ className }: { className?: string }) {
  const t = useTranslate()
  const theme = useThemeStore((state) => state.theme)
  const toggleTheme = useThemeStore((state) => state.toggleTheme)
  const isDark = theme === "dark"

  return (
    <Button
      type="button"
      variant="outline"
      size="preference"
      onClick={toggleTheme}
      aria-label={t(isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro')}
      className={className}
    >
      {isDark ? (
        <Moon className="size-[18px] text-info" />
      ) : (
        <Sun className="size-[18px] text-brand-amber" />
      )}
      {isDark ? t('Modo oscuro') : t('Modo claro')}
    </Button>
  )
}

export { ThemeToggle }
