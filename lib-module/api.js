// A previous v1 service may already own the VM. Never replace that service.
export function supportsCloneKeys(service) {
    return typeof service.resolveSprite === 'function' && typeof service.spriteNames === 'function';
}
export { failure as error, success } from '@kubohiroya/turbowarp-runtime-adapter/extension';
