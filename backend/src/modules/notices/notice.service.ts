import prisma from '../../config/db';

const DEFAULT_FLASH_LIMIT = 5;

/**
 * Returns latest Post records marked as flash alerts (`isFlashAlert: true`),
 * ordered by newest first (`createdAt desc`).
 */
export async function getFlashNotices(limit = DEFAULT_FLASH_LIMIT) {
  return prisma.post.findMany({
    where: {
      isFlashAlert: true,
    },
    select: {
      id: true,
      title: true,
      slug: true,
      excerpt: true,
      content: true,
      coverImageUrl: true,
      isNotice: true,
      isFlashAlert: true,
      isPublished: true,
      publishedAt: true,
      createdAt: true,
      updatedAt: true,
      author: {
        select: {
          id: true,
          name: true,
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
    take: limit,
  });
}
