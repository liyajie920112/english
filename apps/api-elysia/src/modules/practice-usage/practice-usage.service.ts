import type { Prisma } from '@prisma/client';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import { prisma } from '../../lib/prisma';

export function getShanghaiDayKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function calculatePracticeTimeDelta(existingSeconds: number, totalSeconds: number) {
  return Math.max(0, totalSeconds - existingSeconds);
}

export class PracticeUsageService {
  private isVipActive(user: { vipPermanent: boolean; vipExpireAt: Date | null }) {
    return user.vipPermanent || (!!user.vipExpireAt && user.vipExpireAt > new Date());
  }

  async consume(tx: Prisma.TransactionClient, userId: number, addedPracticeSeconds: number) {
    if (addedPracticeSeconds <= 0) return;

    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { vipPermanent: true, vipExpireAt: true },
    });
    if (!user) throw new HttpError(401, '用户不存在或登录已失效');

    const dayKey = getShanghaiDayKey();
    const usage = await tx.userDailyPracticeUsage.findUnique({
      where: { userId_dayKey: { userId, dayKey } },
      select: { practiceSeconds: true },
    });
    const usedSeconds = usage?.practiceSeconds ?? 0;
    const quotaSeconds = Math.max(0, env.freeDailyQuotaSeconds);

    if (!this.isVipActive(user) && usedSeconds + addedPracticeSeconds > quotaSeconds) {
      const remainingSeconds = Math.max(0, quotaSeconds - usedSeconds);
      const quotaHint =
        remainingSeconds <= 0
          ? `尊贵会员每日练习时长上限为${Math.floor(quotaSeconds / 60)}分钟，今日已用尽。开通VIP可解锁不限时练习与全部功能。`
          : `尊贵会员每日练习时长上限为${Math.floor(quotaSeconds / 60)}分钟，今日剩余${remainingSeconds}秒。开通VIP可解锁不限时练习与全部功能。`;
      throw new HttpError(403, quotaHint);
    }

    await tx.userDailyPracticeUsage.upsert({
      where: { userId_dayKey: { userId, dayKey } },
      update: { practiceSeconds: { increment: addedPracticeSeconds } },
      create: { userId, dayKey, practiceSeconds: addedPracticeSeconds },
    });
  }

  async getDailyQuotaStatus(userId: number) {
    const quotaSeconds = Math.max(0, env.freeDailyQuotaSeconds);
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { vipPermanent: true, vipExpireAt: true },
    });
    if (!user) throw new HttpError(401, '用户不存在或登录已失效');
    const isVip = this.isVipActive(user);
    const dayKey = getShanghaiDayKey();
    const usage = await prisma.userDailyPracticeUsage.findUnique({
      where: { userId_dayKey: { userId, dayKey } },
      select: { practiceSeconds: true },
    });
    const usedSeconds = usage?.practiceSeconds ?? 0;
    if (isVip) {
      return {
        dailyQuotaEnabled: true,
        quotaSeconds,
        usedSeconds,
        remainingSeconds: Number.MAX_SAFE_INTEGER,
        exceeded: false,
        isVip: true,
        message: null,
      };
    }

    const remainingSeconds = Math.max(0, quotaSeconds - usedSeconds);
    const exceeded = quotaSeconds > 0 ? usedSeconds >= quotaSeconds : true;
    return {
      dailyQuotaEnabled: true,
      quotaSeconds,
      usedSeconds,
      remainingSeconds,
      exceeded,
      isVip: false,
      message: exceeded
        ? `尊贵会员每日练习时长上限为${Math.floor(quotaSeconds / 60)}分钟，今日已用尽。开通VIP可解锁不限时练习与全部功能。`
        : null,
    };
  }
}
