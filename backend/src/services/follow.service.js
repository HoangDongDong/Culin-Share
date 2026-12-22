const followRepository = require('../repositories/follow.repository');

class FollowService {
    async followUser(followerId, followingId) {
        const target = Number(followingId);
        if (!Number.isSafeInteger(target) || target < 1 || !/^\d+$/.test(String(followingId))) {
            const error = new Error('Mã tác giả không hợp lệ');
            error.statusCode = 400;
            throw error;
        }
        if (Number(followerId) === target) {
            const error = new Error('Bạn không thể theo dõi chính mình');
            error.statusCode = 400;
            throw error;
        }
        const status = await followRepository.create(followerId, target);
        if (status === 'missing') {
            const error = new Error('Không tìm thấy tác giả');
            error.statusCode = 404;
            throw error;
        }
        return { followed: true, created: status === 'created' };
    }

    async unfollowUser(followerId, followingId) {
        await followRepository.delete(followerId, followingId);
        return { followed: false };
    }

    async getFollowers(userId) {
        return await followRepository.getFollowers(userId);
    }

    async getFollowing(userId) {
        return await followRepository.getFollowing(userId);
    }

    async checkFollowStatus(followerId, followingId) {
        const isFollowing = await followRepository.isFollowing(followerId, followingId);
        return { followed: isFollowing };
    }
}

module.exports = new FollowService();
