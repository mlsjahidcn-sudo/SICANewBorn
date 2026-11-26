'use client';

import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Image from 'next/image';
import { Bot, ChevronRight, Mail, MessageSquare, X } from 'lucide-react';
import { useI18n } from '@/lib/i18n';
import { track } from '@/lib/analytics';
import { WHATSAPP_PHONE } from '@/lib/contact';

/**
 * ContactLauncher — the one floating button on public pages.
 *
 * Replaces three separate floating buttons (WhatsApp circle bottom-left,
 * navy "contact options" square above it, crimson AI-chat square
 * bottom-right). Two of them were chat icons in opposite corners, and
 * together they covered page content on every screen. One button now
 * opens a short menu: WhatsApp (first — it is how most students reach
 * the team), the AI assistant, WeChat and email.
 *
 * The AI chat code is only downloaded when a visitor picks it.
 */
const Chatbot = dynamic(() => import('@/components/ai/Chatbot').then((m) => m.Chatbot), {
  ssr: false,
  loading: () => null,
});

const EMAIL = 'info@studyinchina.academy';

function whatsappHref(locale: 'en' | 'zh'): string {
  const text =
    locale === 'zh'
      ? '你好，我想了解去中国留学的详情，可以帮我吗？'
      : "Hi SICA, I'm interested in studying in China. Can you help me?";
  return `https://wa.me/${WHATSAPP_PHONE}?text=${encodeURIComponent(text)}`;
}

function WhatsAppGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c.016 1.987.547 3.948 1.55 5.68L.057 24l6.51-1.708a11.882 11.882 0 0 0 5.483 1.378h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}

function WeChatGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path d="M8.5 8C5.46 8 3 10.46 3 13.5c0 1.69.94 3.18 2.41 4.13l-.6 1.84 2.13-1.07c.49.07.99.1 1.5.1.18 0 .36 0 .54-.02-.11-.4-.18-.81-.18-1.23 0-2.66 2.46-4.81 5.5-4.81.18 0 .35 0 .52.02C14.4 10.13 11.74 8 8.5 8zM6 12.5c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm5 0c-.55 0-1-.45-1-1s.45-1 1-1 1 .45 1 1-.45 1-1 1zm5.5 1c-2.49 0-4.5 1.79-4.5 4 0 1.32.78 2.49 1.99 3.22l-.5 1.5 1.74-.87c.4.06.81.09 1.27.09 2.49 0 4.5-1.79 4.5-4s-2.01-3.94-4.5-3.94zm-2 2.5c-.41 0-.75-.34-.75-.75s.34-.75.75-.75.75.34.75.75-.34.75-.75.75zm4 0c-.41 0-.75-.34-.75-.75s.34-.75.75-.75.75.34.75.75-.34.75-.75.75z" />
    </svg>
  );
}

const ROW =
  'flex w-full items-center gap-3 border border-gray-200 p-3 text-left transition-colors hover:border-[#1B2A4A] hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#9B1B30]';

export function ContactLauncher() {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const [showWeChat, setShowWeChat] = useState(false);
  const [chatRequest, setChatRequest] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!showWeChat) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setShowWeChat(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showWeChat]);

  const openAssistant = (): void => {
    setOpen(false);
    setChatRequest((n) => n + 1);
  };

  return (
    <>
      {!chatOpen && (
        <div ref={containerRef} className="fixed bottom-4 right-4 z-50 sm:bottom-6 sm:right-6">
          {open && (
            <div
              role="dialog"
              data-state="open"
              aria-label={t('stickyContact.title')}
              className="fixed inset-x-0 bottom-0 w-full border-t-2 border-[#1B2A4A] bg-white shadow-2xl sm:absolute sm:inset-auto sm:bottom-[4.5rem] sm:right-0 sm:w-80 sm:border-2"
              style={{ animation: 'sica-popover-in 160ms ease-out' }}
            >
              <div className="flex items-start justify-between gap-3 bg-[#1B2A4A] px-4 py-3 text-white">
                <div>
                  <h2 className="text-sm font-bold">{t('stickyContact.title')}</h2>
                  <p className="mt-0.5 text-xs text-gray-300">{t('stickyContact.subtitle')}</p>
                </div>
                <button
                  type="button"
                  aria-label={t('contactLauncher.close')}
                  onClick={() => setOpen(false)}
                  className="p-1 text-gray-300 transition-colors hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-2 p-4">
                <a
                  href={whatsappHref(locale)}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    track('whatsapp_click', { location: 'contact_launcher', locale });
                    setOpen(false);
                  }}
                  className={ROW}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#25D366]">
                    <WhatsAppGlyph className="h-6 w-6 fill-white" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#1B2A4A]">{t('contact.whatsapp')}</span>
                    <span className="block text-xs text-[#4B5563]">{t('contactLauncher.whatsappDesc')}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                </a>

                <button type="button" onClick={openAssistant} className={ROW}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#9B1B30]">
                    <Bot className="h-5 w-5 text-white" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#1B2A4A]">{t('chat.header')}</span>
                    <span className="block text-xs text-[#4B5563]">{t('contactLauncher.aiDesc')}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setShowWeChat(true);
                  }}
                  className={ROW}
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#07C160]">
                    <WeChatGlyph className="h-6 w-6 fill-white" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#1B2A4A]">{t('contact.wechat')}</span>
                    <span className="block text-xs text-[#4B5563]">{t('contact.wechatDesc')}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                </button>

                <a href={`mailto:${EMAIL}`} className={ROW}>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center bg-[#1B2A4A]">
                    <Mail className="h-5 w-5 text-white" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-[#1B2A4A]">{t('contact.emailLabel')}</span>
                    <span className="block truncate text-xs text-[#4B5563]">{EMAIL}</span>
                  </span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-gray-400" />
                </a>
              </div>
            </div>
          )}

          <button
            ref={triggerRef}
            type="button"
            aria-label={t('stickyContact.buttonLabel')}
            aria-expanded={open}
            aria-haspopup="dialog"
            onClick={() => setOpen((o) => !o)}
            className="flex h-14 w-14 items-center justify-center bg-[#9B1B30] text-white shadow-lg transition-colors duration-150 hover:bg-[#7A1526] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1B2A4A] focus-visible:ring-offset-2"
          >
            {open ? <X className="h-6 w-6" /> : <MessageSquare className="h-6 w-6" />}
          </button>
        </div>
      )}

      {chatRequest > 0 && (
        <Chatbot autoNudge={false} showLauncher={false} openRequest={chatRequest} onOpenChange={setChatOpen} />
      )}

      {showWeChat && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('contact.wechat')}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setShowWeChat(false)}
        >
          <div className="w-full max-w-sm border-2 border-[#1B2A4A] bg-white p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#1B2A4A]">{t('contact.wechat')}</h2>
              <button
                type="button"
                aria-label={t('contactLauncher.close')}
                onClick={() => setShowWeChat(false)}
                className="p-1 text-[#4B5563] transition-colors hover:text-[#1B2A4A]"
              >
                <X size={20} />
              </button>
            </div>
            <div className="relative aspect-square w-full">
              <Image
                src="/wechat-qr.jpeg"
                unoptimized
                alt="WeChat QR code"
                fill
                sizes="(max-width: 384px) 100vw, 384px"
                className="object-contain"
              />
            </div>
            <p className="mt-4 text-center text-sm text-[#4B5563]">{t('contact.wechatDesc')}</p>
          </div>
        </div>
      )}
    </>
  );
}
