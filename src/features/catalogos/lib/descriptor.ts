// Descriptores cotejados con backend local develop 66a42e52652b1f5a334e9371fb3fc39d5b08e872.
// El código, campo y texto original deben coincidir; los datos y textos propios permanecen intactos.
import type { Language } from '@/shared/i18n/language-store'
type Par = readonly [string, string]
type Definicion = { nombre: Par; descripcion: Par; campos: Record<string, Par> }
const etiquetasComunes = {
  vigenciaDesde: ["Vigente desde", "Valid from"],
  vigenciaHasta: ["Vigente hasta", "Valid until"],
  canal: ["Canal", "Channel"],
  codigo: ["Código", "Code"],
  producto: ["Producto", "Product"],
  naturaleza: ["Naturaleza", "Nature"],
  tipo: ["Tipo", "Type"],
  calculo: ["Cálculo", "Calculation"],
  valor: ["Valor", "Value"],
  descripcion: ["Descripción", "Description"],
  nombre: ["Nombre", "Name"],
  orden: ["Orden", "Order"],
} as const

const originales: Record<string, Definicion> = {
  "tasas-interes": {
    "nombre": [
      "Tasas de interés",
      "Interest rates"
    ],
    "descripcion": [
      "Tasas de crédito, ahorro y tarjeta, con rango de monto y vigencia. Se vinculan a productos y subproductos desde Productos.",
      "Loan, savings and card rates, with amount range and effective dates. Link them to products and subproducts from Products."
    ],
    "campos": {
      "tipoTasa": [
        "Tipo de tasa",
        "Rate type"
      ],
      "nombreTipoCredito": [
        "Tipo de crédito",
        "Loan type"
      ],
      "tasaNominalAnual": [
        "Tasa anual",
        "Annual rate"
      ],
      "recargoMoraSobreTasa": [
        "Recargo por mora",
        "Late payment surcharge"
      ],
      "montoMinimo": [
        "Monto mínimo",
        "Minimum amount"
      ],
      "montoMaximo": [
        "Monto máximo",
        "Maximum amount"
      ],
      "plazoMaximoMeses": [
        "Plazo máximo (meses)",
        "Maximum term (months)"
      ],
      "vigenciaDesde": etiquetasComunes.vigenciaDesde,
      "vigenciaHasta": etiquetasComunes.vigenciaHasta
    }
  },
  "comisiones": {
    "nombre": [
      "Comisiones y recargos",
      "Fees and surcharges"
    ],
    "descripcion": [
      "Cobros por canal (fijos o en %). Se vinculan a productos y subproductos; un subproducto puede quedar exonerado.",
      "Charges by channel (fixed or percentage). These are linked to products and subproducts; a subproduct may be exempt."
    ],
    "campos": {
      "categoria": ["Categoría del servicio", "Service category"],
      "valorMaximo": ["Cargo máximo autorizado", "Maximum authorized charge"],
      "montoMinimo": ["Cobro mínimo (solo %)", "Minimum charge (percentage only)"],
      "montoMaximo": ["Cobro máximo (solo %)", "Maximum charge (percentage only)"],
      "codigoCanal": etiquetasComunes.canal,
      "codigo": etiquetasComunes.codigo,
      "grupo": etiquetasComunes.producto,
      "naturaleza": etiquetasComunes.naturaleza,
      "tipoComision": etiquetasComunes.tipo,
      "tipoCalculo": etiquetasComunes.calculo,
      "valor": etiquetasComunes.valor,
      "cuentaIngreso": [
        "Cuenta de ingreso",
        "Income account"
      ],
      "nombreCanal": etiquetasComunes.canal,
      "descripcion": etiquetasComunes.descripcion,
      "vigenciaDesde": etiquetasComunes.vigenciaDesde,
      "vigenciaHasta": etiquetasComunes.vigenciaHasta
    }
  },
  "seguros": {
    "nombre": [
      "Seguros",
      "Insurance"
    ],
    "descripcion": [
      "Seguros (fijos o en %) que se vinculan a productos y subproductos.",
      "Insurance (fixed or percentage) linked to products and subproducts."
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "grupo": etiquetasComunes.producto,
      "nombre": etiquetasComunes.nombre,
      "aseguradora": [
        "Aseguradora",
        "Insurer"
      ],
      "tipoCalculo": etiquetasComunes.calculo,
      "valor": etiquetasComunes.valor,
      "vigenciaDesde": etiquetasComunes.vigenciaDesde,
      "vigenciaHasta": etiquetasComunes.vigenciaHasta
    }
  },
  "sistemas-amortizacion": {
    "nombre": [
      "Sistemas de amortización",
      "Amortization schedules"
    ],
    "descripcion": [
      "Tablas de amortización que puede ofrecer un subproducto de crédito.",
      "Amortization schedules that a loan subproduct can offer."
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": etiquetasComunes.nombre,
      "descripcion": etiquetasComunes.descripcion
    }
  },
  "redes": {
    "nombre": [
      "Redes de tarjeta",
      "Card networks"
    ],
    "descripcion": [
      "Visa, Mastercard… y los requisitos para emitir una tarjeta de la red.",
      "Visa, Mastercard… and the requirements for issuing a card on each network."
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": etiquetasComunes.nombre,
      "descripcion": etiquetasComunes.descripcion,
      "ingresoMinimo": [
        "Ingreso mínimo",
        "Minimum income"
      ],
      "edadMinima": [
        "Edad mínima",
        "Minimum age"
      ],
      "requiereCuentaActiva": [
        "Requiere cuenta activa",
        "Requires active account"
      ]
    }
  },
  "grupos-producto": {
    "nombre": [
      "Tipos de productos",
      "Product types"
    ],
    "descripcion": [
      "Productos de primer nivel (Cuentas, Tarjetas, Créditos, Inversiones). Cada uno es una pestaña en Productos; la naturaleza fija sus reglas.",
      "Top-level products (Accounts, Cards, Loans, Investments). Each has a tab under Products; its nature determines its rules."
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": etiquetasComunes.nombre,
      "naturaleza": etiquetasComunes.naturaleza,
      "descripcion": etiquetasComunes.descripcion,
      "orden": etiquetasComunes.orden
    }
  },
  "segmentos-credito": {
    "nombre": [
      "Segmentos de crédito",
      "Loan segments"
    ],
    "descripcion": [
      "Segmentos SEPS que puede tener un producto de crédito. La cartera contable fija sus cuentas y no cambia después de crearlo.",
      "SEPS segments available to a loan product. The accounting portfolio determines its accounts and cannot be changed after creation."
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": etiquetasComunes.nombre,
      "grupo": [
        "Grupo",
        "Group"
      ],
      "segmentoContable": [
        "Cartera contable",
        "Accounting portfolio"
      ],
      "orden": etiquetasComunes.orden
    }
  },
  "bines": {
    "nombre": [
      "BIN de tarjetas",
      "Card BINs"
    ],
    "descripcion": [
      "Primeros dígitos del número de tarjeta que asigna la red. Cada modelo comercial de tarjeta usa uno.",
      "First digits of the card number assigned by the network. Each card product model uses one."
    ],
    "campos": {
      "codigo": [
        "BIN",
        "BIN"
      ],
      "red": [
        "Red",
        "Network"
      ],
      "fechaRegistro": [
        "Registrado",
        "Registered"
      ]
    }
  },
  "canales": {
    "nombre": [
      "Canales",
      "Channels"
    ],
    "descripcion": [
      "Ventanilla, cajero, banca web… Sus requisitos de seguridad no se editan aquí.",
      "Teller, ATM, online banking… Their security requirements cannot be edited here."
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": etiquetasComunes.nombre,
      "descripcion": etiquetasComunes.descripcion,
      "modo": [
        "Modo",
        "Mode"
      ],
      "requiereTarjeta": [
        "Requiere tarjeta",
        "Requires card"
      ],
      "requierePin": [
        "Requiere PIN",
        "Requires PIN"
      ]
    }
  },
  "denominaciones": {
    "nombre": [
      "Denominaciones",
      "Denominations"
    ],
    "descripcion": [
      "Billetes y monedas que se cuentan en caja y bóveda.",
      "Banknotes and coins counted at the teller and vault."
    ],
    "campos": {
      "tipoPieza": etiquetasComunes.tipo,
      "valor": etiquetasComunes.valor,
      "descripcion": etiquetasComunes.descripcion
    }
  },
  "tipos-movimiento-caja": {
    "nombre": [
      "Tipos de movimiento de caja",
      "Cash movement types"
    ],
    "descripcion": [
      "Motivos de ingreso y egreso de efectivo. La naturaleza no se edita.",
      "Reasons for cash inflows and outflows. The nature cannot be edited."
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "descripcion": etiquetasComunes.descripcion,
      "naturaleza": etiquetasComunes.naturaleza
    }
  },
  "actividades-economicas": {
    "nombre": [
      "Actividades económicas",
      "Economic activities"
    ],
    "descripcion": [
      "Clasificación CIIU 4.0: secciones (A-U) y sus divisiones (01-99). El cliente se registra con una división.",
      "ISIC 4.0 classification: sections (A–U) and their divisions (01–99). The client is registered with a division."
    ],
    "campos": {
      "codigoCiiu": [
        "Código CIIU",
        "ISIC code"
      ],
      "nivel": [
        "Nivel",
        "Level"
      ],
      "seccion": [
        "Sección",
        "Section"
      ],
      "descripcion": etiquetasComunes.descripcion
    }
  },
  "tipos-relacion-cliente": {
    "nombre": ["Tipos de relación de clientes", "Customer relationship types"],
    "descripcion": [
      "Vigencia para registrar nuevos vínculos. Conserva las relaciones ya registradas.",
      "Effective dates apply to new relationships. Existing relationships are preserved.",
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": etiquetasComunes.nombre,
      "vigenciaDesde": etiquetasComunes.vigenciaDesde,
      "vigenciaHasta": etiquetasComunes.vigenciaHasta,
    },
  },
  "motivos-bloqueo-cuenta": {
    "nombre": ["Motivos de bloqueo de cuenta", "Account block reasons"],
    "descripcion": [
      "Motivos disponibles al bloquear una cuenta. El historial conserva el motivo registrado.",
      "Reasons available when blocking an account. The history keeps the original reason.",
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": etiquetasComunes.nombre,
      "vigenciaDesde": ["Vigente desde", "Effective from"],
      "vigenciaHasta": ["Vigente hasta", "Effective to"],
    },
  },
  "motivos-estado-cuenta": {
    "nombre": ["Motivos de estado de cuentas", "Account status reasons"],
    "descripcion": [
      "Vigencia de motivos para operaciones nuevas. Conserva el historial.",
      "Effective dates apply to new operations. Existing history is preserved.",
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": etiquetasComunes.nombre,
      "vigenciaDesde": etiquetasComunes.vigenciaDesde,
      "vigenciaHasta": etiquetasComunes.vigenciaHasta,
    },
  },
  "motivos-estado-tarjeta": {
    "nombre": ["Motivos de estado de tarjetas", "Card status reasons"],
    "descripcion": [
      "Vigencia de motivos para operaciones nuevas. Conserva el historial.",
      "Effective dates apply to new operations. Existing history is preserved.",
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": etiquetasComunes.nombre,
      "vigenciaDesde": etiquetasComunes.vigenciaDesde,
      "vigenciaHasta": etiquetasComunes.vigenciaHasta,
    },
  },
  "motivos-rechazo-interbancario": {
    "nombre": ["Motivos de rechazo interbancario", "Interbank rejection reasons"],
    "descripcion": [
      "Motivos disponibles para resultados nuevos de órdenes interbancarias.",
      "Reasons available for new interbank order outcomes.",
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "descripcion": etiquetasComunes.descripcion,
      "vigenciaDesde": ["Vigente desde", "Effective from"],
      "vigenciaHasta": ["Vigente hasta", "Effective to"],
    },
  },
  "instituciones-financieras": {
    "nombre": ["Instituciones financieras", "Financial institutions"],
    "descripcion": [
      "Vigencia para nuevas órdenes. Las órdenes ya registradas conservan la institución asignada.",
      "Effective dates apply to new orders. Existing orders keep their assigned institution.",
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": ["Institución", "Institution"],
      "vigenciaDesde": ["Vigente desde", "Effective from"],
      "vigenciaHasta": ["Vigente hasta", "Effective to"],
    },
  },
  "tipos-antecedente": {
    "nombre": [
      "Tipos de antecedente",
      "Background types"
    ],
    "descripcion": [
      "Delitos del COIP que se revisan al vincular un cliente. Crítico impide la vinculación; Alto la deja pendiente de la revisión del supervisor. La categoría no se edita.",
      "COIP offenses checked when linking a client. Critical prevents linking; High leaves it pending supervisor review. The category cannot be edited."
    ],
    "campos": {
      "grupoCoip": [
        "Grupo del COIP",
        "COIP group"
      ],
      "nombre": etiquetasComunes.nombre,
      "categoria": [
        "Categoría",
        "Category"
      ],
      "puedeImpedirVinculacion": [
        "Impide la vinculación",
        "Prevents onboarding"
      ]
    }
  },
  "clases-documento-cliente": {
    "nombre": ["Clases de documento de cliente", "Customer document classes"],
    "descripcion": [
      "Vigencia de clases opcionales para nuevas cargas. Los respaldos exigidos conservan sus reglas.",
      "Effective dates for optional document classes on new uploads. Required evidence keeps its existing rules."
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": etiquetasComunes.nombre,
      "obligatorioNatural": ["Obligatorio para persona natural", "Required for an individual"],
      "obligatorioJuridico": ["Obligatorio para persona jurídica", "Required for a legal entity"],
      "vigenciaDesde": etiquetasComunes.vigenciaDesde,
      "vigenciaHasta": etiquetasComunes.vigenciaHasta
    }
  },
  "tipos-direccion": {
    "nombre": [
      "Tipos de dirección",
      "Address types"
    ],
    "descripcion": [
      "Tipos de ubicación del cliente. Retirar un tipo conserva las direcciones existentes.",
      "Customer location types. Retiring a type preserves existing addresses."
    ],
    "campos": {
      "codigo": etiquetasComunes.codigo,
      "nombre": etiquetasComunes.nombre
    }
  },
  "paises": {
    "nombre": [
      "Países",
      "Countries"
    ],
    "descripcion": [
      "Nacionalidad y país de residencia de los clientes (ISO 3166-1).",
      "Customer nationality and country of residence (ISO 3166-1)."
    ],
    "campos": {
      "codigoPais": etiquetasComunes.codigo,
      "codigoNumerico": [
        "Código numérico",
        "Numeric code"
      ],
      "nombrePais": etiquetasComunes.nombre
    }
  },
  "ciudades": {
    "nombre": [
      "Ciudades",
      "Cities"
    ],
    "descripcion": [
      "Ciudades y provincias de direcciones y agencias.",
      "Cities and provinces for addresses and branches."
    ],
    "campos": {
      "codigoPais": [
        "País",
        "Country"
      ],
      "provincia": [
        "Provincia",
        "Province"
      ],
      "nombre": etiquetasComunes.nombre
    }
  }
}
export function descriptorCatalogo(language: Language, clave: string, propiedad: 'nombre' | 'descripcion' | 'campos', valor: string, campo = ''): string {
  const def = Object.hasOwn(originales, clave) ? originales[clave] : undefined
  if (language === 'es' || !def) return valor
  const par = propiedad === 'campos' ? def.campos[campo] : def[propiedad]
  if (par && par[0] === valor) return par[1]
  if (clave === 'comisiones' && propiedad === 'campos' && campo === 'valor' && valor === 'Valor (USD o %)') return 'Value (USD or %)'
  return valor
}

/** Valor de enum fijo del contrato; no modifica el valor enviado ni otros campos. */
export function valorCatalogo(language: Language, clave: string, campo: string, valor: string): string {
  if (language === 'es' && clave === 'tipos-movimiento-caja' && campo === 'naturaleza') return valor === 'I' ? 'Ingreso' : valor === 'E' ? 'Egreso' : valor
  if (language !== 'en') return valor
  // Solo enums del contrato y únicamente en su campo correspondiente.
  const opciones: Record<string, Record<string, string>> = {
    'tipos-movimiento-caja:naturaleza': { I: 'Inflow', E: 'Outflow', Ingreso: 'Inflow', Egreso: 'Outflow' },
    'canales:modo': { Digital: 'Digital', Presencial: 'In person', Ambos: 'Both' },
    'denominaciones:tipoPieza': { Billete: 'Banknote', Moneda: 'Coin' },
    'comisiones:tipoCalculo': { Fijo: 'Fixed', Porcentaje: 'Percentage' },
    'comisiones:naturaleza': { COMISION: 'Fee', RECARGO: 'Surcharge' },
    'comisiones:categoria': { BASICO: 'Basic', CARGO_MAXIMO: 'Maximum charge', DIFERENCIADO: 'Differentiated', ENTRE_ENTIDADES: 'Between institutions' },
    'comisiones:tipoComision': { Retiro: 'Withdrawal', Transferencia: 'Transfer', Consulta: 'Inquiry', Mantenimiento: 'Maintenance', 'Emision Tarjeta': 'Card issuance', 'Reposicion Tarjeta': 'Card replacement', Chequera: 'Checkbook', Certificado: 'Certificate', 'Cheque Protestado': 'Dishonored check', 'Gastos Cobranza': 'Collection costs', Precancelacion: 'Early repayment', Otro: 'Other' },
    'tasas-interes:tipoTasa': { CREDITO: 'Loan', AHORRO: 'Savings', INVERSION: 'Investment', TARJETA_COMPRA: 'Card purchases', TARJETA_AVANCE: 'Card cash advances', TARJETA_DIFERIDO: 'Card installments', TARJETA_EXTERIOR: 'Card international purchases', TARJETA_MORA: 'Card late payment' },
    'seguros:tipoCalculo': { Fijo: 'Fixed', Porcentaje: 'Percentage' },
  }
  const campoOpciones = clave + ':' + campo
  const valores = Object.hasOwn(opciones, campoOpciones) ? opciones[campoOpciones] : undefined
  return valores && Object.hasOwn(valores, valor) ? valores[valor] : valor
}
