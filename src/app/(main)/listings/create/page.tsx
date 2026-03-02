'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import Header from '@/components/layout/Header';
import Footer from '@/components/layout/Footer';
import { useAuth } from '@/contexts/AuthContext';
import { listingsApi, uploadApi, categoriesApi } from '@/lib/api-client';
import { PAYMENT_PRODUCTS } from '@/lib/payments';

// ── Multi-step Post Ad Form ──────────────────────────────────

type Step = 'category' | 'details' | 'contact' | 'boost';

interface FormData {
  categoryId: number | null;
  categorySlug: string;
  categoryName: string;
  locationId: number | null;
  title: string;
  description: string;
  price: string;
  priceCurrency: 'USD' | 'ZIG';
  priceNegotiable: boolean;
  condition: 'new' | 'used' | 'refurbished' | '';
  contactPhone: string;
  contactWhatsapp: string;
  showPhone: boolean;
  attributes: Record<string, string>;
  images: File[];
  productType: string | null;
}

const CATEGORIES = [
  { id: 1, name: 'Property', slug: 'property', icon: '🏠' },
  { id: 2, name: 'Vehicles', slug: 'vehicles', icon: '🚗' },
  { id: 3, name: 'Electronics', slug: 'electronics', icon: '📱' },
  { id: 4, name: 'Jobs', slug: 'jobs', icon: '💼' },
  { id: 5, name: 'Services', slug: 'services', icon: '🛠️' },
  { id: 6, name: 'Agriculture', slug: 'agriculture', icon: '🌾' },
  { id: 7, name: 'Animals & Pets', slug: 'animals-pets', icon: '🐄' },
  { id: 8, name: 'Other', slug: 'other', icon: '📦' },
];

export default function PostAdPage() {
  const { isAuthenticated, user } = useAuth();
  const router = useRouter();

  const [step, setStep] = useState<Step>('category');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [form, setForm] = useState<FormData>({
    categoryId: null,
    categorySlug: '',
    categoryName: '',
    locationId: null,
    title: '',
    description: '',
    price: '',
    priceCurrency: 'USD',
    priceNegotiable: false,
    condition: 'used',
    contactPhone: user?.phone?.replace('+263', '0') || '',
    contactWhatsapp: '',
    showPhone: true,
    attributes: {},
    images: [],
    productType: null,
  });

  const [imagePreviews, setImagePreviews] = useState<string[]>([]);

  const updateForm = useCallback(<K extends keyof FormData>(key: K, value: FormData[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  }, []);

  // ── Step navigation ──────────────────────────────────────

  const goToStep = (nextStep: Step) => {
    setError(null);
    setStep(nextStep);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ── Image handling ───────────────────────────────────────

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    const maxImages = 5;

    if (form.images.length + files.length > maxImages) {
      setError(`Maximum ${maxImages} images allowed on free listing`);
      return;
    }

    // Generate previews
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreviews((prev) => [...prev, reader.result as string]);
      };
      reader.readAsDataURL(file);
    });

    updateForm('images', [...form.images, ...files]);
  };

  const removeImage = (index: number) => {
    const newImages = [...form.images];
    const newPreviews = [...imagePreviews];
    newImages.splice(index, 1);
    newPreviews.splice(index, 1);
    updateForm('images', newImages);
    setImagePreviews(newPreviews);
  };

  // ── Validation ───────────────────────────────────────────

  const validateDetails = (): string | null => {
    if (!form.title || form.title.length < 10) return 'Title must be at least 10 characters';
    if (!form.description || form.description.length < 30)
      return 'Description must be at least 30 characters';
    if (!form.locationId) return 'Please select a location';
    return null;
  };

  const validateContact = (): string | null => {
    if (!form.contactPhone) return 'Phone number is required';
    const zwPhone = form.contactPhone.replace(/^0/, '+263');
    if (!/^\+263[0-9]{9}$/.test(zwPhone)) return 'Enter a valid Zimbabwe phone number';
    return null;
  };

  // ── Submit ───────────────────────────────────────────────

  const handleSubmit = async () => {
    setIsSubmitting(true);
    setError(null);

    try {
      // 1. Upload images first
      let imageKeys: string[] = [];
      if (form.images.length > 0) {
        setUploadProgress(10);
        const uploadResult = await uploadApi.images(form.images);
        imageKeys = uploadResult.data.map((img) => img.key.replace('/original.webp', ''));
        setUploadProgress(60);
      }

      // 2. Format phone number
      const phone = form.contactPhone.startsWith('0')
        ? '+263' + form.contactPhone.slice(1)
        : form.contactPhone;

      // 3. Create listing
      const result = await listingsApi.create({
        categoryId: form.categoryId,
        locationId: form.locationId,
        title: form.title,
        description: form.description,
        price: form.price ? parseFloat(form.price) : undefined,
        priceCurrency: form.priceCurrency,
        priceNegotiable: form.priceNegotiable,
        condition: form.condition || undefined,
        contactPhone: phone,
        contactWhatsapp: form.contactWhatsapp
          ? (form.contactWhatsapp.startsWith('0')
              ? '+263' + form.contactWhatsapp.slice(1)
              : form.contactWhatsapp)
          : phone,
        showPhone: form.showPhone,
        attributes: form.attributes,
        imageKeys,
      });

      setUploadProgress(100);

      // 4. Redirect to listing
      router.push(`/listings/${result.data.slug}?new=1`);
    } catch (err: any) {
      setError(err?.message || 'Failed to post listing. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ── Step indicators ──────────────────────────────────────

  const steps: { id: Step; label: string }[] = [
    { id: 'category', label: 'Category' },
    { id: 'details', label: 'Details' },
    { id: 'contact', label: 'Contact' },
    { id: 'boost', label: 'Publish' },
  ];

  const stepIndex = steps.findIndex((s) => s.id === step);

  return (
    <>
      <Header />
      <main className="container-page py-4 max-w-2xl">
        <h1 className="text-2xl font-bold text-gray-900 mb-1">Post Your Ad</h1>
        <p className="text-sm text-gray-500 mb-5">Free listing — takes less than 2 minutes</p>

        {/* Step progress */}
        <div className="flex items-center gap-0 mb-6">
          {steps.map((s, i) => (
            <div key={s.id} className="flex items-center flex-1">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold
                              flex-shrink-0 transition-colors
                              ${i <= stepIndex ? 'bg-primary-600 text-white' : 'bg-gray-200 text-gray-500'}`}>
                {i < stepIndex ? '✓' : i + 1}
              </div>
              <span className={`hidden sm:block ml-1.5 text-xs font-medium
                               ${i <= stepIndex ? 'text-primary-600' : 'text-gray-400'}`}>
                {s.label}
              </span>
              {i < steps.length - 1 && (
                <div className={`flex-1 h-0.5 mx-2 transition-colors
                                ${i < stepIndex ? 'bg-primary-600' : 'bg-gray-200'}`} />
              )}
            </div>
          ))}
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-3 mb-4 text-sm">
            {error}
          </div>
        )}

        {/* ── STEP 1: Category ────────────────────── */}
        {step === 'category' && (
          <div className="card p-5">
            <h2 className="text-lg font-bold text-gray-900 mb-4">What are you posting?</h2>
            <div className="grid grid-cols-2 gap-3">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => {
                    updateForm('categoryId', cat.id);
                    updateForm('categorySlug', cat.slug);
                    updateForm('categoryName', cat.name);
                    goToStep('details');
                  }}
                  className={`flex items-center gap-3 p-4 border-2 rounded-xl text-left
                              transition-all hover:border-primary-500 hover:bg-primary-50
                              ${form.categoryId === cat.id
                                ? 'border-primary-600 bg-primary-50'
                                : 'border-gray-200'}`}
                >
                  <span className="text-2xl" aria-hidden>{cat.icon}</span>
                  <span className="font-medium text-gray-800 text-sm">{cat.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ── STEP 2: Details ─────────────────────── */}
        {step === 'details' && (
          <div className="card p-5 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">
              {form.categoryName} Details
            </h2>

            {/* Title */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Title <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={form.title}
                onChange={(e) => updateForm('title', e.target.value)}
                placeholder="Be specific — e.g. 'Toyota Hilux 2019 Double Cab Diesel'"
                className="form-input"
                maxLength={150}
              />
              <p className="text-xs text-gray-400 mt-1">{form.title.length}/150 characters</p>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description <span className="text-red-500">*</span>
              </label>
              <textarea
                value={form.description}
                onChange={(e) => updateForm('description', e.target.value)}
                placeholder="Describe the item — condition, features, why you are selling..."
                className="form-input min-h-[120px] resize-y"
                maxLength={2000}
              />
              <p className="text-xs text-gray-400 mt-1">{form.description.length}/2000 characters</p>
            </div>

            {/* Price */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Price</label>
              <div className="flex gap-2">
                <select
                  value={form.priceCurrency}
                  onChange={(e) => updateForm('priceCurrency', e.target.value as 'USD' | 'ZIG')}
                  className="form-input w-24"
                >
                  <option value="USD">USD $</option>
                  <option value="ZIG">ZIG</option>
                </select>
                <input
                  type="number"
                  value={form.price}
                  onChange={(e) => updateForm('price', e.target.value)}
                  placeholder="0.00"
                  className="form-input flex-1"
                  min={0}
                />
              </div>
              <label className="flex items-center gap-2 mt-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.priceNegotiable}
                  onChange={(e) => updateForm('priceNegotiable', e.target.checked)}
                  className="w-4 h-4 accent-primary-600"
                />
                <span className="text-sm text-gray-600">Price is negotiable</span>
              </label>
            </div>

            {/* Condition */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Condition</label>
              <div className="flex gap-3">
                {(['new', 'used', 'refurbished'] as const).map((c) => (
                  <label key={c} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="radio"
                      name="condition"
                      value={c}
                      checked={form.condition === c}
                      onChange={() => updateForm('condition', c)}
                      className="accent-primary-600"
                    />
                    <span className="text-sm text-gray-700 capitalize">{c}</span>
                  </label>
                ))}
              </div>
            </div>

            {/* Location */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Location <span className="text-red-500">*</span>
              </label>
              <select
                value={form.locationId || ''}
                onChange={(e) => updateForm('locationId', Number(e.target.value))}
                className="form-input"
              >
                <option value="">Select your location</option>
                <optgroup label="Harare">
                  <option value="1">Harare — City</option>
                  <option value="2">Avondale</option>
                  <option value="3">Borrowdale</option>
                  <option value="4">Glen View</option>
                  <option value="5">Highfield</option>
                  <option value="6">Chitungwiza</option>
                </optgroup>
                <optgroup label="Bulawayo">
                  <option value="11">Bulawayo — City</option>
                  <option value="12">Suburbs</option>
                  <option value="13">Nketa</option>
                </optgroup>
                <optgroup label="Other Provinces">
                  <option value="20">Mutare / Manicaland</option>
                  <option value="21">Gweru / Midlands</option>
                  <option value="22">Masvingo</option>
                  <option value="23">Kwekwe</option>
                  <option value="24">Chinhoyi / Mashonaland West</option>
                </optgroup>
              </select>
            </div>

            {/* Photos */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Photos (up to 5 free)
              </label>
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 mb-2">
                {imagePreviews.map((preview, i) => (
                  <div key={i} className="relative aspect-square bg-gray-100 rounded-lg overflow-hidden">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={preview} alt={`Preview ${i + 1}`} className="w-full h-full object-cover" />
                    <button
                      onClick={() => removeImage(i)}
                      className="absolute top-0.5 right-0.5 w-5 h-5 bg-red-500 text-white
                                 rounded-full text-xs flex items-center justify-center"
                      aria-label="Remove image"
                    >
                      ×
                    </button>
                    {i === 0 && (
                      <span className="absolute bottom-0 left-0 right-0 bg-black/50 text-white
                                       text-xs text-center py-0.5">
                        Cover
                      </span>
                    )}
                  </div>
                ))}

                {imagePreviews.length < 5 && (
                  <label className="aspect-square border-2 border-dashed border-gray-300 rounded-lg
                                    flex flex-col items-center justify-center cursor-pointer
                                    hover:border-primary-400 hover:bg-primary-50 transition-colors">
                    <span className="text-2xl text-gray-400">+</span>
                    <span className="text-xs text-gray-400">Add Photo</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={handleImageSelect}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
              <p className="text-xs text-gray-400">
                Good photos get 3× more responses. First photo = cover image.
              </p>
            </div>

            <div className="flex gap-3 pt-2">
              <button onClick={() => goToStep('category')} className="btn-secondary flex-1 text-sm py-2">
                ← Back
              </button>
              <button
                onClick={() => {
                  const err = validateDetails();
                  if (err) { setError(err); return; }
                  goToStep('contact');
                }}
                className="btn-primary flex-2 text-sm py-2 flex-1"
              >
                Continue →
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 3: Contact ─────────────────────── */}
        {step === 'contact' && (
          <div className="card p-5 space-y-4">
            <h2 className="text-lg font-bold text-gray-900">Contact Information</h2>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Phone Number <span className="text-red-500">*</span>
              </label>
              <div className="flex">
                <span className="inline-flex items-center px-3 bg-gray-100 border border-r-0
                                 border-gray-300 rounded-l-lg text-sm text-gray-500">
                  +263
                </span>
                <input
                  type="tel"
                  value={form.contactPhone}
                  onChange={(e) => updateForm('contactPhone', e.target.value)}
                  placeholder="077 123 4567"
                  className="form-input rounded-l-none"
                  maxLength={12}
                />
              </div>
            </div>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={form.showPhone}
                onChange={(e) => updateForm('showPhone', e.target.checked)}
                className="w-5 h-5 accent-primary-600"
              />
              <div>
                <p className="text-sm font-medium text-gray-800">Show my phone number publicly</p>
                <p className="text-xs text-gray-500">Buyers can call directly</p>
              </div>
            </label>

            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={true}
                readOnly
                className="w-5 h-5 accent-green-500"
              />
              <div>
                <p className="text-sm font-medium text-gray-800 flex items-center gap-1">
                  Enable WhatsApp contact button
                  <span className="bg-green-100 text-green-700 text-xs px-1.5 py-0.5 rounded">
                    Recommended
                  </span>
                </p>
                <p className="text-xs text-gray-500">
                  WhatsApp gets 5× more responses than phone calls
                </p>
              </div>
            </label>

            <div className="flex gap-3 pt-2">
              <button onClick={() => goToStep('details')} className="btn-secondary flex-1 text-sm py-2">
                ← Back
              </button>
              <button
                onClick={() => {
                  const err = validateContact();
                  if (err) { setError(err); return; }
                  goToStep('boost');
                }}
                className="btn-primary flex-1 text-sm py-2"
              >
                Continue →
              </button>
            </div>
          </div>
        )}

        {/* ── STEP 4: Boost & Publish ─────────────── */}
        {step === 'boost' && (
          <div className="space-y-4">
            <div className="card p-5">
              <h2 className="text-lg font-bold text-gray-900 mb-1">Choose Visibility</h2>
              <p className="text-sm text-gray-500 mb-4">
                Your free listing will be posted. Optionally boost it for more views.
              </p>

              <div className="space-y-3">
                {/* Free option */}
                <label className={`flex items-center gap-3 p-4 border-2 rounded-xl cursor-pointer transition-colors
                                   ${!form.productType ? 'border-primary-600 bg-primary-50' : 'border-gray-200'}`}>
                  <input
                    type="radio"
                    name="boost"
                    checked={!form.productType}
                    onChange={() => updateForm('productType', null)}
                    className="accent-primary-600"
                  />
                  <div className="flex-1">
                    <p className="font-medium text-gray-900">Free Listing</p>
                    <p className="text-xs text-gray-500">Standard placement in search results</p>
                  </div>
                  <span className="font-bold text-gray-900">$0</span>
                </label>

                {/* Paid boosts */}
                {Object.entries(PAYMENT_PRODUCTS).map(([key, product]) => (
                  <label key={key}
                    className={`flex items-center gap-3 p-4 border-2 rounded-xl cursor-pointer transition-colors
                                ${form.productType === key ? 'border-gold-500 bg-gold-50' : 'border-gray-200'}`}>
                    <input
                      type="radio"
                      name="boost"
                      checked={form.productType === key}
                      onChange={() => updateForm('productType', key)}
                      className="accent-yellow-500"
                    />
                    <div className="flex-1">
                      <p className="font-medium text-gray-900">{product.name}</p>
                      <p className="text-xs text-gray-500">{product.description}</p>
                    </div>
                    <span className="font-bold text-gray-900">
                      ${product.price.toFixed(2)}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Summary */}
            <div className="card p-4 bg-gray-50">
              <h3 className="font-medium text-gray-900 mb-2 text-sm">Listing Summary</h3>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between">
                  <dt className="text-gray-500">Category</dt>
                  <dd className="font-medium">{form.categoryName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500">Title</dt>
                  <dd className="font-medium truncate max-w-[200px]">{form.title}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500">Price</dt>
                  <dd className="font-medium">
                    {form.price ? `$${form.price} ${form.priceCurrency}` : 'Contact for price'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-gray-500">Photos</dt>
                  <dd className="font-medium">{form.images.length}</dd>
                </div>
              </dl>
            </div>

            {uploadProgress > 0 && uploadProgress < 100 && (
              <div>
                <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary-600 transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
                <p className="text-xs text-gray-500 mt-1 text-center">
                  Uploading photos...
                </p>
              </div>
            )}

            <div className="flex gap-3">
              <button onClick={() => goToStep('contact')} className="btn-secondary flex-1 text-sm py-2"
                disabled={isSubmitting}>
                ← Back
              </button>
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="btn-primary flex-1 py-3 font-bold"
              >
                {isSubmitting ? 'Posting...' : '✓ Publish Listing Free'}
              </button>
            </div>

            <p className="text-xs text-gray-400 text-center">
              By posting, you agree to our{' '}
              <a href="/terms" className="underline">Terms of Service</a>
              {' '}and{' '}
              <a href="/safety" className="underline">Community Guidelines</a>
            </p>
          </div>
        )}
      </main>
      <Footer />
    </>
  );
}
