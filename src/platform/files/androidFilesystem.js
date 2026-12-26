// Capacitor's JS bridge for the packaged app. Keep the official API and
// enums, without the IndexedDB filesystem polyfill used by browser hosts.
import { registerPlugin } from '@capacitor/core'
import { exposeSynapse } from '@capacitor/synapse'
export { Directory, Encoding } from '@capacitor/filesystem/dist/esm/definitions'

export const Filesystem = registerPlugin('Filesystem')
exposeSynapse()
