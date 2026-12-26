import { openDB } from 'idb'

// The wrapping key never leaves this origin. Same-origin scripts can still
// request decryption, so this is an explicit personal-device preference.
const database = () =>
  openDB('pinix-credentials', 1, {
    upgrade(db) {
      db.createObjectStore('connections')
    },
  })
const label = (id, authorization) => new TextEncoder().encode(JSON.stringify([1, id, authorization]))

export async function reveal(id, authorization) {
  const db = await database()
  try {
    const stored = await db.get('connections', id)
    if (!stored || stored.authorization !== authorization) return
    const { key, iv, data } = stored
    return new TextDecoder().decode(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv, additionalData: label(id, authorization) },
        key,
        data,
      ),
    )
  } finally {
    db.close()
  }
}

async function wrap(id, authorization, secret) {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const data = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: label(id, authorization) },
    key,
    new TextEncoder().encode(secret),
  )
  return { key, iv, data, authorization }
}

// Publish the catalogue while the transaction can still roll back. A
// failed durable commit restores the previous catalogue before returning.
export async function replaceSecret(previous, next, publish) {
  const wrapped = next && (await wrap(next.id, next.authorization, next.secret))
  const db = await database()
  const tx = db.transaction('connections', 'readwrite')
  let restore
  try {
    if (previous) {
      const entry = await tx.store.get(previous.id)
      if (entry && entry.authorization !== previous.authorization) throw Error('此连接已更新，请重新打开。')
      await tx.store.delete(previous.id)
    }
    if (next) await tx.store.put(wrapped, next.id)
    restore = publish()
    await tx.done
  } catch (error) {
    if (!restore) {
      try {
        tx.abort()
      } catch {
        /* already aborted by the browser */
      }
    }
    await tx.done.catch(() => {})
    restore?.()
    throw error
  } finally {
    db.close()
  }
}
