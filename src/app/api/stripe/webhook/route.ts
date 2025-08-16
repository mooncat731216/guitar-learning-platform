import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

// 強制使用 Node.js runtime 以確保 raw body 處理正確
export const runtime = 'nodejs';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { 
  apiVersion: '2024-06-20' 
});

// 使用 Service Role Key 進行後端操作（絕對不能暴露到前端）
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

export async function POST(req: NextRequest) {
  try {
    const rawBody = await req.text();
    const signature = req.headers.get('stripe-signature');

    if (!signature) {
      console.error('Missing Stripe signature');
      return NextResponse.json(
        { error: 'Missing signature' }, 
        { status: 400 }
      );
    }

    let event: Stripe.Event;

    try {
      event = stripe.webhooks.constructEvent(
        rawBody,
        signature,
        process.env.STRIPE_WEBHOOK_SECRET!
      );
    } catch (err) {
      console.error('Webhook signature verification failed:', err);
      return NextResponse.json(
        { error: 'Invalid signature' }, 
        { status: 400 }
      );
    }

    console.log('Processing webhook event:', event.type);

    // 處理訂閱建立或更新
    if (event.type === 'customer.subscription.created' || 
        event.type === 'customer.subscription.updated') {
      
      const subscription = event.data.object as Stripe.Subscription;
      const userId = subscription.metadata?.user_id;

      if (!userId) {
        console.error('No user_id in subscription metadata');
        return NextResponse.json({ received: true });
      }

      // 判斷方案類型
      const planId = subscription.items.data[0]?.price?.recurring?.interval === 'year' 
        ? 'yearly' 
        : 'monthly';

      // 更新用戶訂閱狀態
      const { error } = await supabase
        .from('user_subscriptions')
        .upsert({
          user_id: userId,
          plan_id: planId,
          status: subscription.status,
          stripe_subscription_id: subscription.id,
          current_period_start: new Date(subscription.current_period_start * 1000).toISOString(),
          current_period_end: new Date(subscription.current_period_end * 1000).toISOString(),
          updated_at: new Date().toISOString()
        });

      if (error) {
        console.error('Failed to update subscription:', error);
        return NextResponse.json(
          { error: 'Database update failed' }, 
          { status: 500 }
        );
      }

      console.log(`Subscription ${event.type} processed for user ${userId}`);
    }

    // 處理訂閱取消
    if (event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object as Stripe.Subscription;
      const userId = subscription.metadata?.user_id;

      if (!userId) {
        console.error('No user_id in subscription metadata');
        return NextResponse.json({ received: true });
      }

      // 更新訂閱狀態為取消
      const { error } = await supabase
        .from('user_subscriptions')
        .update({ 
          status: 'canceled',
          updated_at: new Date().toISOString()
        })
        .eq('user_id', userId);

      if (error) {
        console.error('Failed to cancel subscription:', error);
        return NextResponse.json(
          { error: 'Database update failed' }, 
          { status: 500 }
        );
      }

      console.log(`Subscription canceled for user ${userId}`);
    }

    // 處理發票付款失敗
    if (event.type === 'invoice.payment_failed') {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = invoice.subscription as string;

      if (subscriptionId) {
        // 更新訂閱狀態為逾期
        const { error } = await supabase
          .from('user_subscriptions')
          .update({ 
            status: 'past_due',
            updated_at: new Date().toISOString()
          })
          .eq('stripe_subscription_id', subscriptionId);

        if (error) {
          console.error('Failed to update past_due status:', error);
        }

        console.log(`Payment failed for subscription ${subscriptionId}`);
      }
    }

    return NextResponse.json({ received: true });

  } catch (error) {
    console.error('Webhook processing error:', error);
    return NextResponse.json(
      { error: 'Internal server error' }, 
      { status: 500 }
    );
  }
}
