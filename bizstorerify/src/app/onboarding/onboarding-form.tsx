"use client";

import { useActionState, useState } from "react";
import { CheckCircle2, Globe } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  BUSINESS_CATEGORIES,
  SUPPORTED_COUNTRIES,
  SUPPORTED_TIMEZONES,
} from "@/config/business";
import { isReservedSubdomain } from "@/config/reserved-subdomains";
import { createStoreAction } from "@/modules/tenants/actions";

interface OnboardingFormProps {
  rootDomain: string;
  defaultEmail: string;
  emailVerified: boolean;
}

function suggestSubdomain(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

const selectClasses =
  "mt-1.5 h-10 w-full rounded-lg border border-[#DCE6DA] bg-white px-3 text-sm text-[#072415] transition-colors focus:border-[#237B14] focus:outline-none focus:ring-2 focus:ring-[#237B14]/20";

export function OnboardingForm({ rootDomain, defaultEmail, emailVerified }: OnboardingFormProps) {
  const [state, formAction, pending] = useActionState(createStoreAction, null);

  const [businessName, setBusinessName] = useState("");
  const [storeName, setStoreName] = useState("");
  const [editedStoreName, setEditedStoreName] = useState(false);
  const [subdomain, setSubdomain] = useState("");
  const [editedSubdomain, setEditedSubdomain] = useState(false);
  const [category, setCategory] = useState("");
  const [timezone, setTimezone] = useState("Africa/Lagos");
  const [description, setDescription] = useState("");
  const [countryCode, setCountryCode] = useState("NG");
  const [currency, setCurrency] = useState("NGN");
  const [supportEmail, setSupportEmail] = useState(defaultEmail);
  const [contactPhone, setContactPhone] = useState("");
  const [addressLine1, setAddressLine1] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [postalCode, setPostalCode] = useState("");

  const cleanRoot = rootDomain.replace(/:\d+$/, "");
  const cleanSub = subdomain.trim().toLowerCase();
  const subPatternValid = /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/.test(cleanSub);
  const subIsReserved = cleanSub.length >= 3 && isReservedSubdomain(cleanSub);
  const showSubWarning = cleanSub.length > 0 && (!subPatternValid || subIsReserved);

  return (
    <form action={formAction} className="space-y-8">
      {state?.message ? (
        <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
      ) : null}

      <section className="space-y-4">
        <div className="border-b border-[#EDF3EC] pb-2.5">
          <h2 className="font-display text-sm font-semibold text-[#072415]">
            1. Business identity
          </h2>
          <p className="mt-0.5 text-xs text-[#5A7566]">
            Tell us your business name and pick the web address for your online store.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="businessName">Business name</Label>
            <Input
              id="businessName"
              name="businessName"
              required
              value={businessName}
              onChange={(e) => {
                const value = e.target.value;
                setBusinessName(value);
                if (!editedStoreName) {
                  setStoreName(value);
                }
                if (!editedSubdomain) {
                  setSubdomain(suggestSubdomain(value));
                }
              }}
              className="mt-1.5"
              placeholder="Benny Gadgets Limited"
            />
            {state?.fieldErrors?.businessName ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.businessName[0]}</p>
            ) : null}
          </div>

          <div>
            <Label htmlFor="storeName">Store name</Label>
            <Input
              id="storeName"
              name="storeName"
              required
              value={storeName}
              onChange={(e) => {
                setEditedStoreName(true);
                setStoreName(e.target.value);
                if (!editedSubdomain) {
                  setSubdomain(suggestSubdomain(e.target.value));
                }
              }}
              className="mt-1.5"
              placeholder="Benny Gadgets"
            />
            {state?.fieldErrors?.storeName ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.storeName[0]}</p>
            ) : null}
          </div>
        </div>

        <div>
          <Label htmlFor="subdomain">Free Bizstorerify subdomain</Label>
          <div className="mt-1.5 flex rounded-lg border border-[#DCE6DA] bg-white transition-colors focus-within:border-[#237B14] focus-within:ring-2 focus-within:ring-[#237B14]/20">
            <input
              id="subdomain"
              name="subdomain"
              required
              value={subdomain}
              onChange={(e) => {
                setEditedSubdomain(true);
                setSubdomain(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
              }}
              placeholder="bennygadgets"
              className="h-10 min-w-0 flex-1 rounded-l-lg bg-transparent px-3 font-mono text-sm text-[#072415] placeholder:text-[#8BA093] focus:outline-none"
            />
            <span className="inline-flex h-10 items-center rounded-r-lg border-l border-[#DCE6DA] bg-[#F5F9F4] px-3 font-mono text-xs text-[#4D695A] whitespace-nowrap">
              .{cleanRoot}
            </span>
          </div>

          {showSubWarning ? (
            <p className="mt-1.5 text-xs text-red-700">
              {subIsReserved
                ? "This store address is reserved. Please choose another name."
                : "Use at least 3 lowercase letters, numbers, or hyphens (cannot start or end with a hyphen)."}
            </p>
          ) : cleanSub.length >= 3 && subPatternValid ? (
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#237B14]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              Store URL preview:{" "}
              <span className="font-mono text-[#062B16]">
                https://{cleanSub}.{cleanRoot}
              </span>
            </p>
          ) : (
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[#5A7566]">
              <Globe className="h-3.5 w-3.5 shrink-0 text-[#7D9687]" />
              You can connect your own custom domain later without losing this address.
            </p>
          )}

          {state?.fieldErrors?.subdomain ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.subdomain[0]}</p>
          ) : null}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="category">Business category</Label>
            <select
              id="category"
              name="category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={selectClasses}
            >
              <option value="">Select a category (optional)</option>
              {BUSINESS_CATEGORIES.map((cat) => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="timezone">Timezone</Label>
            <select
              id="timezone"
              name="timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className={selectClasses}
            >
              {SUPPORTED_TIMEZONES.map((tz) => (
                <option key={tz.value} value={tz.value}>
                  {tz.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <Label htmlFor="description">Short description</Label>
          <textarea
            id="description"
            name="description"
            rows={2}
            maxLength={500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Briefly describe what your business sells."
            className="mt-1.5 w-full rounded-lg border border-[#DCE6DA] bg-white px-3 py-2 text-sm text-[#072415] placeholder:text-[#8BA093] transition-colors focus:border-[#237B14] focus:outline-none focus:ring-2 focus:ring-[#237B14]/20"
          />
          {state?.fieldErrors?.description ? (
            <p className="mt-1 text-xs text-red-700">{state.fieldErrors.description[0]}</p>
          ) : null}
        </div>
      </section>

      <section className="space-y-4">
        <div className="border-b border-[#EDF3EC] pb-2.5">
          <h2 className="font-display text-sm font-semibold text-[#072415]">
            2. Contact &amp; region
          </h2>
          <p className="mt-0.5 text-xs text-[#5A7566]">
            You can upload your logo, connect Paystack, and add products right after creating your
            store.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="countryCode">Country</Label>
            <select
              id="countryCode"
              name="countryCode"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              className={selectClasses}
            >
              {SUPPORTED_COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="currency">Primary currency</Label>
            <select
              id="currency"
              name="currency"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className={selectClasses}
            >
              <option value="NGN">NGN — Nigerian Naira</option>
              <option value="USD">USD — US Dollar</option>
              <option value="GBP">GBP — British Pound</option>
              <option value="EUR">EUR — Euro</option>
              <option value="GHS">GHS — Ghanaian Cedi</option>
              <option value="KES">KES — Kenyan Shilling</option>
              <option value="ZAR">ZAR — South African Rand</option>
            </select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="supportEmail">Business email</Label>
            <Input
              id="supportEmail"
              name="supportEmail"
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className="mt-1.5"
              placeholder="orders@yourbusiness.com"
            />
            {state?.fieldErrors?.supportEmail ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.supportEmail[0]}</p>
            ) : null}
          </div>

          <div>
            <Label htmlFor="contactPhone">Contact phone</Label>
            <Input
              id="contactPhone"
              name="contactPhone"
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="mt-1.5"
              placeholder="+234 800 000 0000"
            />
            {state?.fieldErrors?.contactPhone ? (
              <p className="mt-1 text-xs text-red-700">{state.fieldErrors.contactPhone[0]}</p>
            ) : null}
          </div>
        </div>

        <div>
          <Label htmlFor="addressLine1">Business address</Label>
          <Input
            id="addressLine1"
            name="addressLine1"
            value={addressLine1}
            onChange={(e) => setAddressLine1(e.target.value)}
            className="mt-1.5"
            placeholder="Street address (optional)"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="city">City</Label>
            <Input
              id="city"
              name="city"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="mt-1.5"
              placeholder="Lagos"
            />
          </div>
          <div>
            <Label htmlFor="state">State / Region</Label>
            <Input
              id="state"
              name="state"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              className="mt-1.5"
              placeholder="Lagos"
            />
          </div>
          <div>
            <Label htmlFor="postalCode">Postal code</Label>
            <Input
              id="postalCode"
              name="postalCode"
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              className="mt-1.5"
              placeholder="100001"
            />
          </div>
        </div>
      </section>

      <div className="space-y-4 border-t border-[#EDF3EC] pt-6">
        {state?.message ? (
          <Alert tone={state.ok ? "success" : "error"}>{state.message}</Alert>
        ) : null}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-[#5A7566]">
            {emailVerified
              ? "Starts on the Free plan — no card required."
              : "Verify your email using the banner above before creating your store."}
          </p>
          <Button
            type="submit"
            disabled={pending || !emailVerified || showSubWarning}
            className="w-full sm:w-auto sm:min-w-[220px]"
          >
            {pending ? "Creating your store..." : "Create business & store"}
          </Button>
        </div>
      </div>
    </form>
  );
}
