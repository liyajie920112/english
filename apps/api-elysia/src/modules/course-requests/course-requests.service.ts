import type { Transporter } from 'nodemailer';
import nodemailer from 'nodemailer';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import type { CreateCourseRequestInput } from './course-requests.controller';

type SessionUserLike = {
  id: number;
  name: string;
  phoneEncrypted?: string | null;
  emailEncrypted?: string | null;
};

export class CourseRequestsService {
  private mailTransporter: Transporter | null = null;
  private readonly dailySubmitCounter = new Map<number, { dayKey: string; count: number }>();

  private getMailTransporter() {
    if (this.mailTransporter) return this.mailTransporter;

    if (
      !env.authEmailSmtpHost ||
      !Number.isFinite(env.authEmailSmtpPort) ||
      !env.authEmailSmtpUser ||
      !env.authEmailSmtpPass ||
      !env.authEmailFrom
    ) {
      throw new HttpError(500, '邮件服务未配置，请先设置 AUTH_EMAIL_SMTP_HOST/PORT/USER/PASS/FROM');
    }

    this.mailTransporter = nodemailer.createTransport({
      host: env.authEmailSmtpHost,
      port: env.authEmailSmtpPort,
      secure: env.authEmailSmtpSecure,
      auth: {
        user: env.authEmailSmtpUser,
        pass: env.authEmailSmtpPass,
      },
    });

    return this.mailTransporter;
  }

  async submit(user: SessionUserLike, payload: CreateCourseRequestInput) {
    if (!env.courseRequestToEmail) {
      throw new HttpError(500, '课程需求邮箱未配置，请先设置 COURSE_REQUEST_TO_EMAIL');
    }
    this.assertDailySubmitLimit(user.id);

    const transporter = this.getMailTransporter();
    const submittedAt = new Date().toLocaleString('zh-CN', { hour12: false });
    const userLine = `用户ID: ${user.id}\n昵称: ${user.name}`;

    const text = [
      '收到新的课程需求提交：',
      '',
      userLine,
      `提交时间: ${submittedAt}`,
      '',
      `课程名称: ${payload.courseName}`,
      `课程资料网盘链接: ${payload.resourceLink}`,
      `课程简介: ${payload.courseSummary}`,
      `学习目标: ${payload.learningGoals}`,
      `适合人群: ${payload.targetAudience}`,
    ].join('\n');

    const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2937;line-height:1.65">
  <h2 style="margin:0 0 12px">收到新的课程需求提交</h2>
  <p style="margin:0 0 10px"><strong>用户ID：</strong>${user.id}<br/><strong>昵称：</strong>${escapeHtml(user.name)}<br/><strong>提交时间：</strong>${escapeHtml(submittedAt)}</p>
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:14px 0" />
  <p style="margin:0 0 8px"><strong>课程名称：</strong>${escapeHtml(payload.courseName)}</p>
  <p style="margin:0 0 8px"><strong>课程资料网盘链接：</strong><a href="${escapeHtml(payload.resourceLink)}" target="_blank" rel="noreferrer">${escapeHtml(payload.resourceLink)}</a></p>
  <p style="margin:0 0 8px"><strong>课程简介：</strong>${escapeHtml(payload.courseSummary)}</p>
  <p style="margin:0 0 8px"><strong>学习目标：</strong>${escapeHtml(payload.learningGoals)}</p>
  <p style="margin:0"><strong>适合人群：</strong>${escapeHtml(payload.targetAudience)}</p>
</div>`.trim();

    await transporter.sendMail({
      from: env.authEmailFrom,
      to: env.courseRequestToEmail,
      subject: env.courseRequestSubject,
      text,
      html,
    });

    this.incrementDailySubmitCount(user.id);
    return { success: true };
  }

  private getDayKey() {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const year = parts.find((part) => part.type === 'year')?.value ?? '1970';
    const month = parts.find((part) => part.type === 'month')?.value ?? '01';
    const day = parts.find((part) => part.type === 'day')?.value ?? '01';
    return `${year}-${month}-${day}`;
  }

  private assertDailySubmitLimit(userId: number) {
    const dayKey = this.getDayKey();
    const record = this.dailySubmitCounter.get(userId);
    if (!record) return;
    if (record.dayKey !== dayKey) return;
    if (record.count >= 2) {
      throw new HttpError(429, '今日提交次数已达上限（2次），请明天再试');
    }
  }

  private incrementDailySubmitCount(userId: number) {
    const dayKey = this.getDayKey();
    const record = this.dailySubmitCounter.get(userId);
    if (!record || record.dayKey !== dayKey) {
      this.dailySubmitCounter.set(userId, { dayKey, count: 1 });
      return;
    }
    this.dailySubmitCounter.set(userId, { dayKey, count: record.count + 1 });
  }
}

function escapeHtml(input: string) {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
