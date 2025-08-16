import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs';
import { cookies } from 'next/headers';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!, { 
  apiVersion: '2024-06-20' 
});

export async function POST(req: NextRequest) {
  try {
    const { plan } = await req.json(); // 'monthly' | 'yearly'
    
    if (!plan || !['monthly', 'yearly'].includes(plan)) {
      return NextResponse.json(
        { error: 'Invalid plan' }, 
        { status: 400 }
      );
    }

    const supabase = createRouteHandlerClient({ cookies });
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthenticated' }, 
        { status: 401 }
      );
    }

    // 取得價格 ID
    const priceId = plan === 'yearly' 
      ? process.env.STRIPE_PRICE_YEARLY! 
      : process.env.STRIPE_PRICE_MONTHLY!;

    if (!priceId) {
      return NextResponse.json(
        { error: 'Price not configured' }, 
        { status: 500 }
      );
    }

    // 檢查是否已有 Stripe Customer
    let customerId: string;
    const { data: billing } = await supabase
      .from('user_billing')
      .select('stripe_customer_id')
      .eq('user_id', user.id)
      .single();

    if (billing?.stripe_customer_id) {
      customerId = billing.stripe_customer_id;
    } else {
      // 建立新的 Stripe Customer
      const customer = await stripe.customers.create({
        email: user.email!,
        metadata: {
          user_id: user.id
        }
      });
      customerId = customer.id;

      // 儲存到資料庫
      await supabase
        .from('user_billing')
        .upsert({
          user_id: user.id,
          stripe_customer_id: customerId
        });
    }

    // 建立 Checkout Session
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [{ 
        price: priceId, 
        quantity: 1 
      }],
      success_url: `${process.env.NEXT_PUBLIC_APP_URL}/subscribe?success=1`,
      cancel_url: `${process.env.NEXT_PUBLIC_APP_URL}/subscribe?canceled=1`,
      metadata: { 
        user_id: user.id,
        plan_id: plan
      },
      subscription_data: {
        metadata: {
          user_id: user.id,
          plan_id: plan
        }
      }
    });

    return NextResponse.json({ url: session.url });

  } catch (error) {
    console.error('Stripe checkout error:', error);
    return NextResponse.json(
      { error: 'Internal server error' }, 
      { status: 500 }
    );
  }
}
