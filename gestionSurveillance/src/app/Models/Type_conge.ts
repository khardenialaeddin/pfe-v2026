
export class Type_conge {
  id:string;
  paye:number;
  maladie:number;
  sans_solde:string;


    constructor(id: string, paye: number, maladie: number, sans_solde: string) {
        this.id = id;
        this.paye = paye;
        this.maladie = maladie;
        this.sans_solde = sans_solde;
    }

    equals(other: Type_conge): boolean {
        if (!(other instanceof Type_conge)) {
            return false;
        }
        return this.id === other.id;
    }


}