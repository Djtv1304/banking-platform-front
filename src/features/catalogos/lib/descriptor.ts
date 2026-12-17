// Descriptores cotejados con backend local develop 66a42e52652b1f5a334e9371fb3fc39d5b08e872.
// El código, campo y texto original deben coincidir; los datos y textos propios permanecen intactos.
import type { Language } from '@/shared/i18n/language-store'
type Par = readonly [string, string]
type Definicion = { nombre: Par; descripcion: Par; campos: Record<string, Par> }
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
      "vigenciaDesde": [
        "Vigente desde",
        "Valid from"
      ],
      "vigenciaHasta": [
        "Vigente hasta",
        "Valid until"
      ]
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
      "codigoCanal": ["Canal", "Channel"],
      "codigo": [
        "Código",
        "Code"
      ],
      "grupo": [
        "Producto",
        "Product"
      ],
      "naturaleza": [
        "Naturaleza",
        "Nature"
      ],
      "tipoComision": [
        "Tipo",
        "Type"
      ],
      "tipoCalculo": [
        "Cálculo",
        "Calculation"
      ],
      "valor": [
        "Valor",
        "Value"
      ],
      "cuentaIngreso": [
        "Cuenta de ingreso",
        "Income account"
      ],
      "nombreCanal": [
        "Canal",
        "Channel"
      ],
      "descripcion": [
        "Descripción",
        "Description"
      ],
      "vigenciaDesde": [
        "Vigente desde",
        "Valid from"
      ],
      "vigenciaHasta": [
        "Vigente hasta",
        "Valid until"
      ]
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
      "codigo": [
        "Código",
        "Code"
      ],
      "grupo": [
        "Producto",
        "Product"
      ],
      "nombre": [
        "Nombre",
        "Name"
      ],
      "aseguradora": [
        "Aseguradora",
        "Insurer"
      ],
      "tipoCalculo": [
        "Cálculo",
        "Calculation"
      ],
      "valor": [
        "Valor",
        "Value"
      ],
      "vigenciaDesde": [
        "Vigente desde",
        "Valid from"
      ],
      "vigenciaHasta": [
        "Vigente hasta",
        "Valid until"
      ]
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
      "codigo": [
        "Código",
        "Code"
      ],
      "nombre": [
        "Nombre",
        "Name"
      ],
      "descripcion": [
        "Descripción",
        "Description"
      ]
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
      "codigo": [
        "Código",
        "Code"
      ],
      "nombre": [
        "Nombre",
        "Name"
      ],
      "descripcion": [
        "Descripción",
        "Description"
      ],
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
      "codigo": [
        "Código",
        "Code"
      ],
      "nombre": [
        "Nombre",
        "Name"
      ],
      "naturaleza": [
        "Naturaleza",
        "Nature"
      ],
      "descripcion": [
        "Descripción",
        "Description"
      ],
      "orden": [
        "Orden",
        "Order"
      ]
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
      "codigo": [
        "Código",
        "Code"
      ],
      "nombre": [
        "Nombre",
        "Name"
      ],
      "grupo": [
        "Grupo",
        "Group"
      ],
      "segmentoContable": [
        "Cartera contable",
        "Accounting portfolio"
      ],
      "orden": [
        "Orden",
        "Order"
      ]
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
      "codigo": [
        "Código",
        "Code"
      ],
      "nombre": [
        "Nombre",
        "Name"
      ],
      "descripcion": [
        "Descripción",
        "Description"
      ],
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
      "tipoPieza": [
        "Tipo",
        "Type"
      ],
      "valor": [
        "Valor",
        "Value"
      ],
      "descripcion": [
        "Descripción",
        "Description"
      ]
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
      "codigo": [
        "Código",
        "Code"
      ],
      "descripcion": [
        "Descripción",
        "Description"
      ],
      "naturaleza": [
        "Naturaleza",
        "Nature"
      ]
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
      "descripcion": [
        "Descripción",
        "Description"
      ]
    }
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
      "nombre": [
        "Nombre",
        "Name"
      ],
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
      "codigo": [
        "Código",
        "Code"
      ],
      "nombre": [
        "Nombre",
        "Name"
      ]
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
      "codigoPais": [
        "Código",
        "Code"
      ],
      "codigoNumerico": [
        "Código numérico",
        "Numeric code"
      ],
      "nombrePais": [
        "Nombre",
        "Name"
      ]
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
      "nombre": [
        "Nombre",
        "Name"
      ]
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
  if (language !== 'en') return valor
  // Solo enums del contrato y únicamente en su campo correspondiente.
  const opciones: Record<string, Record<string, string>> = {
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
