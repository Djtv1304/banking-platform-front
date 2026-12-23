import { Moon, Sun } from "lucide-react"

import { useThemeStore } from "@/shared/theme"
import { Button } from "@/shared/ui/button"
import { useTranslate } from '@/shared/i18n/use-translate'

function ThemeToggle({ className }: { className?: string }) {
  const t = useTranslate()
  const theme = useThemeStore((state) => state.theme)
  const toggleTheme = useThemeStore((state) => state.toggleTheme)
  const isDark = theme === "dark"
  // El nombre accesible empieza por el texto visible (WCAG 2.5.3): así responde al control por voz
  const visible = isDark ? t('Modo oscuro') : t('Modo claro')

  return (
    <Button
      type="button"
      variant="outline"
      size="preference"
      onClick={toggleTheme}
      aria-label={`${visible}. ${t(isDark ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro')}`}
      className={className}
    >
      {isDark ? (
        <Moon className="size-[18px] text-info" />
      ) : (
        <Sun className="size-[18px] text-link" />
      )}
      {visible}
    </Button>
  )
}

export { ThemeToggle }
