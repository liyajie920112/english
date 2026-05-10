import type { Transporter } from 'nodemailer';
import nodemailer from 'nodemailer';
import { env } from '../../lib/env';
import { HttpError } from '../../lib/http';
import type { CreateSentenceFeedbackInput } from './sentence-feedback.controller';

type SessionUserLike = {
  id: number;
  name: string;
  phoneEncrypted?: string | null;
  emailEncrypted?: string | null;
};

const practiceModeLabelMap: Record<CreateSentenceFeedbackInput['practiceMode'], string> = {
  translate: '听写',
  dictation: '默写',
  listening: '学习',
  puzzle: '拼图',
};

export class SentenceFeedbackService {
  private mailTransporter: Transporter | null = null;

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

  async submit(user: SessionUserLike, payload: CreateSentenceFeedbackInput) {
    if (!env.courseRequestToEmail) {
      throw new HttpError(500, '课程需求邮箱未配置，请先设置 COURSE_REQUEST_TO_EMAIL');
    }
    const transporter = this.getMailTransporter();
    const submittedAt = new Date().toLocaleString('zh-CN', { hour12: false });
    const practiceModeLabel = practiceModeLabelMap[payload.practiceMode];

    const text = [
      '收到新的句子内容反馈：',
      '',
      `用户ID: ${user.id}`,
      `昵称: ${user.name}`,
      `提交时间: ${submittedAt}`,
      '',
      `课程ID: ${payload.coursePublicId}`,
      `章节ID: ${payload.chapterPublicId}`,
      `句子ID: ${payload.sentencePublicId}`,
      `句子英文: ${payload.sentenceEnglish}`,
      `句子中文: ${payload.sentenceChinese || '暂无中文释义'}`,
      `练习模式: ${practiceModeLabel}`,
      `其他问题描述: ${payload.message}`,
    ].join('\n');

    const html = `
<div style="font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1f2937;line-height:1.65">
  <h2 style="margin:0 0 12px">收到新的句子内容反馈</h2>
  <p style="margin:0 0 10px"><strong>用户ID：</strong>${user.id}<br/><strong>昵称：</strong>${escapeHtml(user.name)}<br/><strong>提交时间：</strong>${escapeHtml(submittedAt)}</p>
  <hr style="border:none;border-top:1px solid #e5e7eb;margin:14px 0" />
  <p style="margin:0 0 8px"><strong>课程ID：</strong>${escapeHtml(payload.coursePublicId)}</p>
  <p style="margin:0 0 8px"><strong>章节ID：</strong>${escapeHtml(payload.chapterPublicId)}</p>
  <p style="margin:0 0 8px"><strong>句子ID：</strong>${escapeHtml(payload.sentencePublicId)}</p>
  <p style="margin:0 0 8px"><strong>句子英文：</strong>${escapeHtml(payload.sentenceEnglish)}</p>
  <p style="margin:0 0 8px"><strong>句子中文：</strong>${escapeHtml(payload.sentenceChinese || '暂无中文释义')}</p>
  <p style="margin:0 0 8px"><strong>练习模式：</strong>${escapeHtml(practiceModeLabel)}</p>
  <p style="margin:0"><strong>其他问题描述：</strong>${escapeHtml(payload.message)}</p>
</div>`.trim();

    await transporter.sendMail({
      from: env.authEmailFrom,
      to: env.courseRequestToEmail,
      subject: env.sentenceFeedbackSubject,
      text,
      html,
    });

    return { success: true };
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
