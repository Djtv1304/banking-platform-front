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
  { value: 'en', name: 'Inglés' },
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
          <span aria-hidden="true" className="min-w-7 rounded border border-current/20 px-1 text-center text-[11px] font-semibold uppercase">
            {value}
          </span>
          {t(name)}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}

export function LanguageMenu() {
  const t = useTranslate()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="outline" size="preference">
          <Languages aria-hidden className="size-[18px] text-info" />
          {t('Idioma')}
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
  const selected = language === 'es' ? 'Español' : 'Inglés'

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger className="h-9 gap-2.5 rounded-lg px-2.5">
        <Languages aria-hidden className="size-4" />
        {t('Idioma')}
        <span className="ml-auto text-xs text-muted-foreground">{t(selected)}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <LanguageOptions />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
