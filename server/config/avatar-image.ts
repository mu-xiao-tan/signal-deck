import { APIError, createAuthMiddleware } from 'better-auth/api';
import { imageSize } from 'image-size';

// 头像只持久化为有界缩略图，沿用 Better Auth 的会话、账号行和审计，不保留原图或临时上传。
export const validateAvatarUpdate = createAuthMiddleware(async (context) => {
  if (context.path !== '/update-user') return;
  const body: unknown = context.body;
  if (!body || typeof body !== 'object' || !('image' in body)) return;
  const { image } = body;
  if (image === undefined || image === null) return;

  const prefix = 'data:image/jpeg;base64,';
  if (
    typeof image === 'string' &&
    image.startsWith(prefix) &&
    image.length <= prefix.length + 64 * 1024
  ) {
    const encoded = image.slice(prefix.length);
    const bytes = Buffer.from(encoded, 'base64');
    if (
      bytes.toString('base64') === encoded &&
      bytes.at(-2) === 0xff &&
      bytes.at(-1) === 0xd9
    ) {
      try {
        const { type, width, height } = imageSize(bytes);
        if (type === 'jpg' && width === 192 && height === 192) return;
      } catch {
        // 图像头部无法解析时与其他无效头像使用同一个错误。
      }
    }
  }
  throw new APIError('BAD_REQUEST', {
    code: 'INVALID_AVATAR_IMAGE',
    message: 'The avatar must be a 192 × 192 JPEG thumbnail.',
  });
});
