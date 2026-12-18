import { Languages } from 'lucide-react'

import { useLanguageStore } from '@/shared/i18n/language-store'
import { useTranslate } from '@/shared/i18n/use-translate'
import { Button } from '@/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu'

const options = [
  { value: 'es', name: 'Español' },
  { value: 'en', name: 'English' },
] as const

function LanguageOptions() {
  const t = useTranslate()
  const language = useLanguageStore((state) => state.language)
  const setPreference = useLanguageStore((state) => state.setPreference)

  return (
    <DropdownMenuRadioGroup
      aria-label={t('Idioma')}
      value={language}
      onValueChange={(value) => {
        if (value === 'es' || value === 'en') setPreference(value)
      }}
    >
      {options.map(({ value, name }) => (
        <DropdownMenuRadioItem key={value} value={value} className="min-h-9 gap-2">
          <span lang={value}>{name}</span>
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}

export function LanguageMenu({ compacto = false }: { compacto?: boolean }) {
  const t = useTranslate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="preference" className={compacto ? "max-sm:gap-0 max-sm:px-0" : undefined}>
          <Languages aria-hidden className="size-[18px] text-info" />
          <span className={compacto ? 'max-sm:sr-only' : undefined}>{t('Idioma')}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <LanguageOptions />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function LanguageSubmenu() {
  const t = useTranslate()
  const language = useLanguageStore((state) => state.language)
  const selected = language === 'es' ? 'Español' : 'English'

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className="h-9 gap-2.5 rounded-lg px-2.5">
        <Languages aria-hidden className="size-4" />
        {t('Idioma')}
        <span className="ml-auto text-xs text-muted-foreground"><span lang={language}>{selected}</span></span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <LanguageOptions />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
