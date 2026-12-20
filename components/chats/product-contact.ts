import {messageProductPath, stripProductPathFromContent, productChatPath} from './chat-utils'

export const questions = [
  ['Наличие', 'Подскажите, товар сейчас в наличии?'],
  ['Доставка', 'Есть ли доставка? Сколько она стоит и какие сроки?'],
  ['Самовывоз', 'Где и когда можно забрать товар самостоятельно?'],
] as const

export function addQuestion(text:string,question:string) {
  const body = text.trim()
  if (body.includes(question)) return text
  return body ? body+'\n'+question : question
}

export function inquiry(text:string,product:{id:string;name:string;price:number}) {
  const title = product.name.replace(/\s+/g,' ').trim()
  const price = product.price > 0 ? ' · '+Number(product.price).toLocaleString('ru-RU')+' ₽' : ''
  return [text.trim(),'Товар · '+title+price,productChatPath(product.id)].join('\n')
}

// Treat the snapshot as plain user text, never as a verified price.
export function readInquiry(content:string) {
  const path=messageProductPath(content)
  const lines=content.trimEnd().split('\n')
  const label=lines.at(-2)
  if(path && lines.at(-1)===path && label?.startsWith('Товар · ')) {
    return {path,label:label.slice(8),body:lines.slice(0,-2).join('\n')}
  }
  return {path,label:'',body:stripProductPathFromContent(content)}
}

export type Unconfirmed = {content:string;sender:string;known:Set<string>}

// A message that failed without a reply may still have been saved.
export function delivered(rows:Array<{id:string;sender_id:string;content?:string|null}>, sent:Unconfirmed) {
  return rows.some(row=>row.sender_id===sent.sender && row.content===sent.content && !sent.known.has(row.id))
}

export function mergeMessages<T extends {id:string}>(rows:T[], added:T[]) {
  const unique=new Map(rows.map(row=>[row.id,row]))
  for(const row of added)unique.set(row.id,row)
  return Array.from(unique.values())
}
