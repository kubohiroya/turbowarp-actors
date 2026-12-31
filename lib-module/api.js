// A previous v1 service may already own the VM. Never replace that service.
export function supportsCloneKeys(service) {
    return typeof service.resolveSprite === 'function' && typeof service.spriteNames === 'function';
}
export const success = (value) => ({ ok: true, value });
export const error = (code) => ({ ok: false, code });
