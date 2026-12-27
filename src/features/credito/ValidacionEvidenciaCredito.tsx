import { useTranslate } from '@/shared/i18n/use-translate'
import { useMutation } from '@tanstack/react-query'
import { useAuthStore } from '@/features/auth'
import { apiClient } from '@/shared/api'
import { Button, Input } from '@/shared/ui'

export function ValidacionEvidenciaCredito() {
  const t = useTranslate()
  const agencia = useAuthStore(s => s.user?.idAgencia)
  return agencia ? <FormularioValidacion key={agencia} /> : <p>{t("Selecciona una agencia para validar evidencias.")}</p>
}

function FormularioValidacion() {
  const t = useTranslate()
  const validar = useMutation({
    mutationFn: async (form: FormData) => {
      const raiz = '/api/v1/creditos/solicitudes/' + form.get('solicitud')
      const plan = raiz + '/planes/' + form.get('version')
      await apiClient.post(plan + '/evidencias-desembolso/' + form.get('tipo') + '/validacion', {
        referencia: form.get('referencia'),
      })
    },
  })
  return <section className="grid gap-3">
    <h1 className="font-semibold">{t("Validar evidencia de crédito")}</h1>
    <form className="grid gap-2" onChange={() => validar.reset()} onSubmit={e => {
      e.preventDefault()
      validar.mutate(new FormData(e.currentTarget))
    }}>
      <fieldset disabled={validar.isPending} className="grid gap-2">
        <label>{t("Número interno de solicitud")} <Input name="solicitud" inputMode="numeric" pattern="[1-9][0-9]{0,18}" required /></label>
        <label>{t("Versión del plan")} <Input name="version" type="number" min={1} max={32767} step={1} required /></label>
        <label>{t("Tipo de evidencia")} <select name="tipo" className="block rounded border p-2">
          <option value="GARANTIA_CONSTITUIDA">{t("Garantía constituida")}</option>
          <option value="SEGURO_ACEPTADO">{t("Aceptación de seguro")}</option>
        </select></label>
        <label>{t("Referencia UUID del respaldo")} <Input name="referencia" pattern="[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}" required /></label>
        <label><input type="checkbox" required /> {t("Verifiqué el respaldo y su correspondencia con la solicitud y la versión del plan.")}</label>
        <Button type="submit" disabled={validar.isSuccess}>{t("Validar evidencia")}</Button>
      </fieldset>
    </form>
    {validar.isSuccess && <p role="status">{t("Evidencia validada.")}</p>}
    {validar.isError && <p role="alert">{validar.error.message}</p>}
  </section>
}
