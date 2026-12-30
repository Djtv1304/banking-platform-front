import { describe, expect, it } from 'vitest'

import { esCorreo, esNombre, esRazonSocial, esRepresentante, pareceCorreo } from '@/shared/lib/validaciones'

// La misma tabla de casos que tests/unit/test_validaciones_nombres_correos.py del backend
describe('validaciones de nombres y correos', () => {
  it.each(['ana.perez@example.com', 'a1@sub-dominio.example.org', "o'neil+x@example.org"])('acepta el correo %s', (correo) => {
    expect(esCorreo(correo)).toBe(true)
  })
  it.each(['a@b.c', 'a@example.com', 'ab@b.c', '.ab@example.com', 'ab.@example.com', 'a..b@example.com', 'ab@example..com',
    'ab@-example.com', 'ab@example.c0m', 'ab@localhost', 'm***@example.com'])('rechaza el correo %s', (correo) => {
    expect(esCorreo(correo)).toBe(false)
  })
  it.each(['Al', 'María José', 'Ñu', "O'Brien", 'Pérez-Gil', 'Ma. Ana'])('acepta el nombre %s', (nombre) => {
    expect(esNombre(nombre)).toBe(true)
  })
  it.each(['A', 'A.', ' - ', 'Ana2', 'Ana_', 'Ana!'])('rechaza el nombre %s', (nombre) => {
    expect(esNombre(nombre)).toBe(false)
  })
  it('la razón social admite números y signos', () => {
    expect(esRazonSocial('29 de Octubre & Cía.')).toBe(true)
    expect(esRazonSocial('A.')).toBe(false)
  })
  it.each(['Nguyễn', 'Mª José', 'O‘Brien', 'Oʼbrien', 'D´Ángelo', 'Ana\u00a0María'])('acepta el nombre legítimo %s', (nombre) => {
    expect(esNombre(nombre)).toBe(true)
  })
  it.each(['\x00', '\x1c', '\x85', '\u200b', '\u200e', '\ufeff'])('rechaza el carácter invisible %j', (invisible) => {
    expect(esNombre(`Ana${invisible}`)).toBe(false)
    expect(esRazonSocial(`Comercial${invisible}`)).toBe(false)
    expect(esCorreo(`an${invisible}a@example.com`)).toBe(false)
  })
  it('el representante admite coma', () => {
    expect(esRepresentante('Pérez Gil, Juan')).toBe(true)
    expect(esNombre('Pérez Gil, Juan')).toBe(false)
    expect(esRepresentante(',,')).toBe(false)
  })
  it.each(['josé@example.com', 'ab/c@example.com', 'ab#c@example.com'])('acepta el correo poco común %s y permite buscarlo', (correo) => {
    expect(esCorreo(correo)).toBe(true)
    expect(pareceCorreo(correo)).toBe(true)
  })
})
