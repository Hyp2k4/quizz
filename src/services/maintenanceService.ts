import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";

const MAINTENANCE_CONFIG_REF = doc(db, "system_config", "maintenance");

export const subscribeToMaintenanceMode = (
    onChange: (enabled: boolean) => void,
    onError: (error: Error) => void
) => onSnapshot(
    MAINTENANCE_CONFIG_REF,
    snapshot => onChange(snapshot.exists() && snapshot.data().enabled === true),
    onError
);

export const setMaintenanceMode = async (enabled: boolean): Promise<void> => {
    await setDoc(MAINTENANCE_CONFIG_REF, {
        enabled,
        updatedAt: serverTimestamp()
    }, { merge: true });
};
