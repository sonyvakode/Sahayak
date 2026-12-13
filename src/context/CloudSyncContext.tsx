import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  logOutFirebase,
  OperationType,
  signInWithGoogle,
} from '../lib/firebase';
import { useAuth } from './AuthContext';
import { getCopy } from '../i18n/translations';
import type { CloudOrderSnapshot, OrderRecord, ShgDatasetRowRecord, ShgDatasetSummary } from '../types';

interface CloudSyncContextValue {
  cloudUser: FirebaseUser | null;
  cloudRole: 'leader' | 'member';
  authReady: boolean;
  cloudDatasets: ShgDatasetSummary[];
  cloudOrders: CloudOrderSnapshot[];
  syncBusy: boolean;
  cloudError: string | null;
  signInCloud: (preferredRole?: 'leader' | 'member') => Promise<{ user: FirebaseUser; role: 'leader' | 'member' }>;
  updateCloudRole: (role: 'leader' | 'member') => Promise<void>;
  signOutCloud: () => Promise<void>;
  syncDatasetToCloud: (dataset: ShgDatasetSummary, rows: ShgDatasetRowRecord[]) => Promise<void>;
  syncOrdersToCloud: (orders: OrderRecord[], groupName: string) => Promise<void>;
}

const CloudSyncContext = createContext<CloudSyncContextValue | null>(null);

function sanitizeDocId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  return cleaned || `doc-${Date.now()}`;
}

export function CloudSyncProvider({ children }: { children: React.ReactNode }) {
  const { language } = useAuth();
  const copy = getCopy(language);
  const [cloudUser, setCloudUser] = useState<FirebaseUser | null>(null);
  const [cloudRole, setCloudRole] = useState<'leader' | 'member'>('leader');
  const [authReady, setAuthReady] = useState(false);
  const [cloudDatasets, setCloudDatasets] = useState<ShgDatasetSummary[]>([]);
  const [cloudOrders, setCloudOrders] = useState<CloudOrderSnapshot[]>([]);
  const [syncBusy, setSyncBusy] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCloudUser(user);
      setAuthReady(true);
      if (!user) {
        setCloudDatasets([]);
        setCloudOrders([]);
        setCloudRole('leader');
      } else {
        getDoc(doc(db, 'users', user.uid))
          .then((snap) => {
            if (snap.exists()) {
              const roleVal = snap.data().role;
              if (roleVal === 'leader' || roleVal === 'member') {
                setCloudRole(roleVal);
              }
            }
          })
          .catch(() => {
            // handled on explicit action
          });
      }
    });
    return unsubscribe;
  }, []);

  const ensureUserProfile = async (
    user: FirebaseUser,
    preferredRole?: 'leader' | 'member'
  ): Promise<'leader' | 'member'> => {
    const profilePath = `users/${user.uid}`;
    const userRef = doc(db, 'users', user.uid);
    const chosenRole: 'leader' | 'member' = preferredRole || 'leader';
    try {
      const snap = await getDoc(userRef);
      if (!snap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          email: (user.email || 'leader@sahayakshg.local').slice(0, 200),
          displayName: (user.displayName || user.email || 'SHG Leader').slice(0, 120),
          role: chosenRole,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        setCloudRole(chosenRole);
        return chosenRole;
      }
      const existingRole = snap.data().role === 'member' ? 'member' : 'leader';
      if (preferredRole && preferredRole !== existingRole) {
        await updateDoc(userRef, {
          displayName: (user.displayName || user.email || 'SHG Leader').slice(0, 120),
          role: preferredRole,
          updatedAt: serverTimestamp(),
        });
        setCloudRole(preferredRole);
        return preferredRole;
      }
      setCloudRole(existingRole);
      return existingRole;
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, profilePath);
    }
  };

  useEffect(() => {
    const uid = cloudUser?.uid;
    if (!authReady || !uid) return;

    const datasetsPath = `users/${uid}/datasets`;
    const ordersPath = `users/${uid}/orders`;

    const dsUnsub = onSnapshot(
      query(collection(db, datasetsPath), limit(50)),
      (snapshot) => {
        const items: ShgDatasetSummary[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            name: String(data.name || ''),
            sourceFileName: String(data.sourceFileName || ''),
            datasetType: (data.datasetType as ShgDatasetSummary['datasetType']) || 'custom',
            columns: Array.isArray(data.columns) ? data.columns.map(String) : [],
            rowCount: Number(data.rowCount || 0),
            totalShgs: Number(data.totalShgs || 0),
            totalMembers: Number(data.totalMembers || 0),
            createdAt:
              typeof data.createdAt?.toDate === 'function'
                ? data.createdAt.toDate().toISOString()
                : new Date().toISOString(),
            updatedAt:
              typeof data.updatedAt?.toDate === 'function'
                ? data.updatedAt.toDate().toISOString()
                : new Date().toISOString(),
          };
        });
        setCloudDatasets(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, datasetsPath);
      }
    );

    const ordUnsub = onSnapshot(
      query(collection(db, ordersPath), limit(50)),
      (snapshot) => {
        const items: CloudOrderSnapshot[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            orderId: String(data.orderId || d.id),
            ownerId: String(data.ownerId || uid),
            groupName: String(data.groupName || 'Saraswati Mahila SHG'),
            productName: String(data.productName || ''),
            buyerName: String(data.buyerName || ''),
            quantity: Number(data.quantity || 0),
            deadlineDays: Number(data.deadlineDays || 14),
            status: (data.status as CloudOrderSnapshot['status']) || 'in_progress',
            completionPct: Number(data.completionPct || 0),
            acceptedPieces: Number(data.acceptedPieces || 0),
            reworkPieces: Number(data.reworkPieces || 0),
            totalPayoutInr: Number(data.totalPayoutInr || 0),
          };
        });
        setCloudOrders(items);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, ordersPath);
      }
    );

    return () => {
      dsUnsub();
      ordUnsub();
    };
  }, [authReady, cloudUser?.uid]);

  const signInCloud = async (preferredRole?: 'leader' | 'member') => {
    setCloudError(null);
    setSyncBusy(true);
    try {
      const cred = await signInWithGoogle();
      const role = await ensureUserProfile(cred.user, preferredRole);
      return { user: cred.user, role };
    } catch (err) {
      setCloudError(copy.common.operationFailed);
      throw err;
    } finally {
      setSyncBusy(false);
    }
  };

  const updateCloudRole = async (role: 'leader' | 'member') => {
    if (!cloudUser) throw new Error('Sign in with Google first.');
    setCloudError(null);
    setSyncBusy(true);
    try {
      await ensureUserProfile(cloudUser, role);
    } finally {
      setSyncBusy(false);
    }
  };

  const signOutCloud = async () => {
    await logOutFirebase();
    setCloudDatasets([]);
    setCloudOrders([]);
    setCloudRole('leader');
  };

  const syncDatasetToCloud = async (
    dataset: ShgDatasetSummary,
    rows: ShgDatasetRowRecord[]
  ) => {
    const activeUser = cloudUser || auth.currentUser;
    if (!activeUser) throw new Error('Sign in with Google first to sync datasets.');
    setCloudError(null);
    setSyncBusy(true);

    const uid = activeUser.uid;
    const datasetId = sanitizeDocId(dataset.id);
    const datasetPath = `users/${uid}/datasets/${datasetId}`;

    try {
      await ensureUserProfile(activeUser);
      const dsRef = doc(db, 'users', uid, 'datasets', datasetId);
      const existingSnap = await getDoc(dsRef);
      const columns = (dataset.columns.length > 0 ? dataset.columns : ['Record']).slice(0, 40).map((c) => c.slice(0, 100));

      if (existingSnap.exists()) {
        await updateDoc(dsRef, {
          name: dataset.name.slice(0, 160),
          columns,
          rowCount: Math.max(0, Math.floor(dataset.rowCount)),
          totalShgs: Math.max(0, Math.floor(dataset.totalShgs)),
          totalMembers: Math.max(0, Math.floor(dataset.totalMembers)),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(dsRef, {
          id: datasetId,
          ownerId: uid,
          name: dataset.name.slice(0, 160),
          sourceFileName: dataset.sourceFileName.slice(0, 200),
          datasetType: dataset.datasetType,
          columns,
          rowCount: Math.max(0, Math.floor(dataset.rowCount)),
          totalShgs: Math.max(0, Math.floor(dataset.totalShgs)),
          totalMembers: Math.max(0, Math.floor(dataset.totalMembers)),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Sync up to 100 normalized rows cleanly in Firestore batches on initial creation
      // (rows are immutable under firestore.rules allow update: if false)
      const previewSlice = rows.slice(0, 100);
      if (!existingSnap.exists() && previewSlice.length > 0) {
        const batch = writeBatch(db);
        for (const r of previewSlice) {
          const rowId = sanitizeDocId(r.id || `${datasetId}-R${r.rowIndex + 1}`);
          const rowRef = doc(db, 'users', uid, 'datasets', datasetId, 'rows', rowId);
          batch.set(rowRef, {
            id: rowId,
            datasetId,
            ownerId: uid,
            rowIndex: Math.max(0, Math.floor(r.rowIndex)),
            stateName: (r.stateName || '').slice(0, 120),
            districtName: (r.districtName || '').slice(0, 120),
            blockName: (r.blockName || '').slice(0, 120),
            villageName: (r.villageName || '').slice(0, 160),
            shgName: (r.shgName || '').slice(0, 180),
            shgCount: Math.max(0, Math.floor(r.shgCount || 0)),
            memberCount: Math.max(0, Math.floor(r.memberCount || 0)),
            notes: JSON.stringify(r.raw || {}).slice(0, 1000),
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, datasetPath);
    } finally {
      setSyncBusy(false);
    }
  };

  const syncOrdersToCloud = async (orders: OrderRecord[], groupName: string) => {
    const activeUser = cloudUser || auth.currentUser;
    if (!activeUser) throw new Error('Sign in with Google first to sync orders.');
    setCloudError(null);
    setSyncBusy(true);
    const uid = activeUser.uid;
    const baseOrdersPath = `users/${uid}/orders`;

    try {
      await ensureUserProfile(activeUser);
      for (const o of orders.slice(0, 20)) {
        const orderId = sanitizeDocId(o.id);
        const orderRef = doc(db, 'users', uid, 'orders', orderId);
        const existingSnap = await getDoc(orderRef);

        const completed = Number(o.completed_qty ?? 0);
        const completionPct =
          o.quantity > 0 ? Math.min(100, Math.max(0, Math.round((completed / o.quantity) * 100))) : 0;
        const acceptedPieces = Math.max(0, Math.floor(Number(o.accepted_qty ?? 0)));
        const reworkPieces = Math.max(0, Math.floor(Number(o.rework_qty ?? 0)));
        const pieceRate = Number(o.worker_rate_per_piece ?? 25);
        const totalPayoutInr = Math.round(acceptedPieces * pieceRate * 100) / 100;

        if (existingSnap.exists()) {
          const prevStatus = existingSnap.data().status;
          if (prevStatus === 'completed') continue;
          await updateDoc(orderRef, {
            groupName: (groupName || 'Saraswati Mahila SHG').slice(0, 160),
            productName: (o.product_name || 'Cotton Bags').slice(0, 160),
            buyerName: (o.buyer_name || 'Customer Order').slice(0, 160),
            quantity: Math.max(1, Math.floor(o.quantity)),
            deadlineDays: Math.max(1, Math.floor(o.deadline_days || 14)),
            status: o.status,
            completionPct,
            acceptedPieces,
            reworkPieces,
            totalPayoutInr,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(orderRef, {
            orderId,
            ownerId: uid,
            groupName: (groupName || 'Saraswati Mahila SHG').slice(0, 160),
            productName: (o.product_name || 'Cotton Bags').slice(0, 160),
            buyerName: (o.buyer_name || 'Customer Order').slice(0, 160),
            quantity: Math.max(1, Math.floor(o.quantity)),
            deadlineDays: Math.max(1, Math.floor(o.deadline_days || 14)),
            status: o.status,
            completionPct,
            acceptedPieces,
            reworkPieces,
            totalPayoutInr,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, baseOrdersPath);
    } finally {
      setSyncBusy(false);
    }
  };

  return (
    <CloudSyncContext.Provider
      value={{
        cloudUser,
        cloudRole,
        authReady,
        cloudDatasets,
        cloudOrders,
        syncBusy,
        cloudError,
        signInCloud,
        updateCloudRole,
        signOutCloud,
        syncDatasetToCloud,
        syncOrdersToCloud,
      }}
    >
      {children}
    </CloudSyncContext.Provider>
  );
}

export function useCloudSync() {
  const ctx = useContext(CloudSyncContext);
  if (!ctx) throw new Error('useCloudSync must be used inside CloudSyncProvider');
  return ctx;
}
